import { useEffect, useState, useMemo } from 'react';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import {
  customerService,
  colorService,
  labService,
  rateCalculatorService,
  processStageService,
  chemicalService,
  dyeService,
  orderService
} from '../services/api';
import type {
  CustomerMaster,
  ColorMaster,
  LabMaster,
  ProcessStageMaster,
  ChemicalMaster,
  DyeMaster,
  Order
} from '../types/types';
import { formatCurrency, formatNumber } from '../utils/utils';
import {
  Calculator,
  FileText,
  FileSpreadsheet,
  Save,
  BarChart3,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  Eye,
  X
} from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import RateCalculatorPreview from '../components/RateCalculatorPreview';
import SearchableItemSelect from '../components/SearchableItemSelect';
import type { SelectOption } from '../components/SearchableItemSelect';

function normalizeOrderColorIds(raw: unknown): number[] {
  if (!raw || !Array.isArray(raw)) return [];
  return raw.map((x) => Number(x)).filter((n) => !Number.isNaN(n));
}

/** Union of colors from orders: persisted color_master_ids plus lab-linked color. */
function colorMasterIdsFromOrders(orders: Order[]): number[] {
  const set = new Set<number>();
  for (const o of orders) {
    normalizeOrderColorIds((o as Order).colorMasterIds).forEach((id) => set.add(id));
    const labC =
      o.labMaster?.colorMaster?.colorMasterId ?? o.labMaster?.colorMasterId;
    if (labC != null) set.add(Number(labC));
  }
  return Array.from(set).sort((a, b) => a - b);
}

interface UsageItem {
  id: string; // unique item id for UI tracking
  type: 'chemical' | 'dye';
  itemId: number;
  itemName: string;
  percentage: number | '';
  quantity: number | '';
  rate: number | '';
}

interface StageData {
  id: string; // unique stage id for UI tracking
  stageId?: number;
  stageName: string;
  items: UsageItem[];
  collapsed: boolean;
}

export default function RateCalculator() {
  const { addToast } = useToast();

  /* dropdown data */
  const [customers, setCustomers] = useState<CustomerMaster[]>([]);
  const [colors, setColors] = useState<ColorMaster[]>([]);
  const [labs, setLabs] = useState<LabMaster[]>([]);

  const [chemicals, setChemicals] = useState<ChemicalMaster[]>([]);
  const [dyes, setDyes] = useState<DyeMaster[]>([]);
  const [allProcessStages, setAllProcessStages] = useState<ProcessStageMaster[]>([]);

  /* form state */
  const [customerId, setCustomerId] = useState<string>('');
  const [customerOrders, setCustomerOrders] = useState<Order[]>([]);
  const [selectedColorId, setSelectedColorId] = useState<number | null>(null);
  const [selectedLabId, setSelectedLabId] = useState<number | null>(null);

  /* editable stages state */
  const [stages, setStages] = useState<StageData[]>([]);
  const [hasCalculated, setHasCalculated] = useState(false);

  /* loading state */
  const [calculating, setCalculating] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  /* load master data */
  useEffect(() => {
    customerService.getAll().then(data => setCustomers(data.filter(x => x.isActive !== false))).catch(() => { });
    colorService.getAll().then(data => setColors(data.filter(x => x.isActive !== false))).catch(() => { });
    labService.getAll().then(data => setLabs(data.filter(x => x.isActive !== false))).catch(() => { });

    // Fetch newly required masters for dynamic editing
    chemicalService.getAll({ order: ['chemicalName ASC'], include: [{ relation: 'brand' }] }).then(data => setChemicals(data.filter(x => x.isActive !== false))).catch(() => { });
    dyeService.getAll({ order: ['dyeName ASC'], include: [{ relation: 'brand' }] }).then(data => setDyes(data.filter(x => x.isActive !== false))).catch(() => { });
    processStageService.getAll().then(data => setAllProcessStages(data.filter(x => x.isActive !== false))).catch(() => { });
  }, []);

  /* Fetch orders when customer changes */
  useEffect(() => {
    if (customerId) {
      setLoadingOrders(true);
      orderService.getAll({
        where: { customerId: Number(customerId) },
        include: [
          {
            relation: 'labMaster',
            scope: { include: [{ relation: 'colorMaster' }] }
          }
        ]
      }).then((ords) => {
        setCustomerOrders(ords);
        if (ords.length === 0) {
          addToast('warning', 'No orders found. Please create an order first.');
        }
        setLoadingOrders(false);
      }).catch(() => {
        setLoadingOrders(false);
      });
    } else {
      setCustomerOrders([]);
    }
    setSelectedColorId(null);
    setSelectedLabId(null);
  }, [customerId, addToast]);

  const [loadingOrders, setLoadingOrders] = useState(false);

  /** Colors available for the dropdown = union across this customer's orders (multi-color orders included). */
  const colorsFromCustomerOrders = useMemo(() => {
    const ids = colorMasterIdsFromOrders(customerOrders);
    return ids
      .map((id) => colors.find((c) => c.colorMasterId === id))
      .filter((c): c is ColorMaster => c != null);
  }, [customerOrders, colors]);

  const handleCalculate = async () => {
    if (!customerId) {
      addToast('error', 'Please select a customer');
      return;
    }
    if (!selectedLabId) {
      addToast('error', 'Please select a lab number');
      return;
    }

    setCalculating(true);

    try {
      const payload: any = {
        customer_id: Number(customerId),
        lab_master_id: selectedLabId
      };

      const data = await rateCalculatorService.calculate(payload as Parameters<typeof rateCalculatorService.calculate>[0]);

      // Map response to editable local stages
      const mappedStages: StageData[] = data.stages.map((stage: any, sIdx: number) => ({
        id: `stage_${sIdx}_${Date.now()}`,
        stageId: stage.stage_id,
        stageName: stage.stage_name,
        collapsed: false,
        items: stage.items.map((item: any, iIdx: number) => {
          let itemId = 0;
          if (item.item_type === 'chemical') {
            const c = chemicals.find(ch => ch.chemicalName === item.item_name);
            if (c) itemId = c.chemicalId || 0;
          } else {
            const d = dyes.find(dy => dy.dyeName === item.item_name);
            if (d) itemId = d.dyeId || 0;
          }

          return {
            id: `item_${sIdx}_${iIdx}_${Date.now()}`,
            type: item.item_type as 'chemical' | 'dye',
            itemId,
            itemName: item.item_name,
            percentage: item.percentage,
            quantity: item.quantity,
            rate: item.rate
          };
        })
      }));

      setStages(mappedStages);
      setHasCalculated(true);
      addToast('success', 'Rate calculated. You can now tweak the recipe.');
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Calculation failed');
    } finally {
      setCalculating(false);
    }
  };

  /* ═══ Dynamic Stage Operations ═══ */

  const handleAddStage = () => {
    setStages(prev => [...prev, {
      id: `new_stage_${Date.now()}`,
      stageName: 'New Stage',
      items: [],
      collapsed: false
    }]);
  };

  const handleRemoveStage = (id: string) => {
    if (!confirm('Remove this entire stage?')) return;
    setStages(prev => prev.filter(s => s.id !== id));
  };

  const toggleStageCollapse = (id: string) => {
    setStages(prev => prev.map(s => s.id === id ? { ...s, collapsed: !s.collapsed } : s));
  };

  const handleAddRow = (stageId: string) => {
    setStages(prev => prev.map(s => {
      if (s.id === stageId) {
        return {
          ...s,
          items: [...s.items, {
            id: `item_${Date.now()}`,
            type: 'chemical',
            itemId: 0,
            itemName: '',
            percentage: '',
            quantity: '',
            rate: ''
          }]
        };
      }
      return s;
    }));
  };

  const handleRemoveRow = (stageId: string, itemId: string) => {
    setStages(prev => prev.map(s => {
      if (s.id === stageId) {
        return { ...s, items: s.items.filter(i => i.id !== itemId) };
      }
      return s;
    }));
  };

  const handleItemChange = (stageId: string, itemId: string, field: keyof UsageItem, value: any) => {
    setStages(prev => prev.map(s => {
      if (s.id === stageId) {
        const newItems = s.items.map(i => {
          if (i.id === itemId) {
            const updated = { ...i, [field]: value };

            // Auto update Rate and ItemName if item selected changes
            if (field === 'itemId') {
              const id = Number(value);
              if (updated.type === 'chemical') {
                const chem = chemicals.find(c => c.chemicalId === id);
                if (chem) {
                  updated.rate = chem.baseRate || '';
                  updated.itemName = chem.chemicalName;
                }
              } else {
                const dye = dyes.find(d => d.dyeId === id);
                if (dye) {
                  updated.rate = dye.baseRate || '';
                  updated.itemName = dye.dyeName;
                }
              }
            } else if (field === 'type') {
              updated.itemId = 0;
              updated.itemName = '';
              updated.rate = '';
            }

            return updated;
          }
          return i;
        });
        return { ...s, items: newItems };
      }
      return s;
    }));
  };

  const handleStageNameChange = (stageId: string, value: string) => {
    const selectedStage = allProcessStages.find(s => s.stageId === Number(value));
    setStages(prev => prev.map(s => {
      if (s.id === stageId) {
        return {
          ...s,
          stageId: selectedStage?.stageId || 0,
          stageName: selectedStage?.stageName || 'Existing Stage'
        };
      }
      return s;
    }));
  };

  /* ═══ Keyboard Navigation for Spreadsheet ═══ */
  const handleKeyDown = (e: React.KeyboardEvent, stageId: string, itemIdx: number, fieldName: string) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      // Move down to the same column in the next row
      const nextId = `${stageId}-${itemIdx + 1}-${fieldName}`;
      const nextEl = document.getElementById(nextId);

      if (nextEl) {
        nextEl.focus();
      } else {
        // End of column, add a new row automatically
        handleAddRow(stageId);
        setTimeout(() => {
          document.getElementById(nextId)?.focus();
        }, 50);
      }
    }
  };


  /* ═══ Smart Stage Selection Logic ═══ */
  const selectedStageIds = useMemo(() => {
    return stages.map(s => s.stageId).filter(Boolean) as number[];
  }, [stages]);

  /* ═══ Searchable Dropdown Options ═══ */
  const chemicalOptions: SelectOption[] = useMemo(() =>
    chemicals.map(c => ({
      id: c.chemicalId || 0,
      name: c.chemicalName,
      brandName: c.brand?.brandName,
      code: c.chemicalCode,
    })),
    [chemicals]
  );

  const dyeOptions: SelectOption[] = useMemo(() =>
    dyes.map(d => ({
      id: d.dyeId || 0,
      name: d.dyeName,
      brandName: d.brand?.brandName,
      code: d.dyeCode,
    })),
    [dyes]
  );



  /* ═══ Real-Time Derived Calculations ═══ */

  const computedStages = useMemo(() => {
    return stages.map(stage => {
      let stageChemCost = 0;
      let stageDyeCost = 0;

      const itemsWithAmount = stage.items.map(item => {
        const qty = Number(item.quantity) || 0;
        const rate = Number(item.rate) || 0;
        const amount = qty * rate;

        if (item.type === 'chemical') stageChemCost += amount;
        else stageDyeCost += amount;

        return { ...item, amount };
      });

      return {
        ...stage,
        items: itemsWithAmount,
        stageChemicalCost: stageChemCost,
        stageDyeCost: stageDyeCost,
        stageTotal: stageChemCost + stageDyeCost
      };
    });
  }, [stages]);

  const totalChemicalCost = computedStages.reduce((sum, s) => sum + s.stageChemicalCost, 0);
  const totalDyeCost = computedStages.reduce((sum, s) => sum + s.stageDyeCost, 0);
  const grandTotal = totalChemicalCost + totalDyeCost;

  /* ═══ Export & Preview Logic ═══ */
  const getCustomerName = () => {
    return customers.find(c => c.customerId === Number(customerId))?.customerName || 'N/A';
  }
  const getColorName = () => {
    if (!selectedColorId) return 'N/A';
    return colors.find(c => c.colorMasterId === selectedColorId)?.colorName || 'N/A';
  }

  const getLabCode = () => {
    if (!selectedLabId) return 'N/A';
    const lab = labs.find(l => l.labMasterId === selectedLabId);
    return lab?.labCode || lab?.labName || 'N/A';
  }

  const formatExportNumber = (num: number) => num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const exportToExcel = () => {
    try {
      const wsData: any[][] = [];

      // Company Header
      wsData.push(["Ganapathy Process", "", "", "", "", ""]);
      wsData.push(["123 Industrial Area, Tirupur - 641652", "", "", "", "", ""]);
      wsData.push(["Email: contact@Ganapathyprocess.com", "", "", "", "", ""]);
      wsData.push([]);
      wsData.push(["Rate Calculation Recipe", "", "", "", "", ""]);
      wsData.push(["Customer:", getCustomerName(), "", "Color:", getColorName(), "Lab No:", getLabCode()]);
      wsData.push([]);

      wsData.push(["Stage Name", "Type", "Item Name", "Quantity (KG)", "Rate (Rs)", "Amount (Rs)"]);

      computedStages.forEach((stage, sIdx) => {
        if (stage.items.length === 0) return;

        wsData.push([`${sIdx + 1}. ${stage.stageName}`]);

        stage.items.forEach((item) => {
          wsData.push([
            "",
            item.type.charAt(0).toUpperCase() + item.type.slice(1),
            item.itemName || "—",
            Number(item.quantity || 0),
            Number(item.rate || 0),
            Number(item.amount || 0),
          ]);
        });

        wsData.push(["", "", "", "", "Stage Total", Number(stage.stageTotal || 0)]);
        wsData.push([]);
      });

      wsData.push(["", "", "", "", "Chemical Total", Number(totalChemicalCost || 0)]);
      wsData.push(["", "", "", "", "Dye Total", Number(totalDyeCost || 0)]);
      wsData.push(["", "", "", "", "Grand Total", Number(grandTotal || 0)]);

      const ws = XLSX.utils.aoa_to_sheet(wsData);

      // Column Widths
      ws['!cols'] = [
        { wch: 25 }, // Stage Name
        { wch: 15 }, // Type
        { wch: 30 }, // Item Name
        { wch: 15 }, // Qty
        { wch: 15 }, // Rate
        { wch: 20 }  // Amount
      ];

      // Merges
      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } }, // Ganapathy Process
        { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } }, // Address
        { s: { r: 2, c: 0 }, e: { r: 2, c: 5 } }, // Email
        { s: { r: 4, c: 0 }, e: { r: 4, c: 5 } }, // Rate Calculation Recipe
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Recipe");
      XLSX.writeFile(wb, `Rate_Calculation_${getColorName()}.xlsx`);
      addToast('success', 'Exported to Excel successfully!');
    } catch (err) {
      addToast('error', 'Failed to export to Excel');
    }
  };

  const exportToPdf = () => {
    try {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.width;

      // Company Header (Centered)
      doc.setFontSize(16);
      doc.setFont("helvetica", "bold");
      doc.text("Ganapathy Process", pageWidth / 2, 15, { align: "center" });

      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.text("123 Industrial Area, Tirupur - 641652", pageWidth / 2, 21, { align: "center" });
      doc.text("Email: contact@Ganapathyprocess.com", pageWidth / 2, 26, { align: "center" });

      // Divider
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.5);
      doc.line(14, 30, pageWidth - 14, 30);

      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Rate Calculation Recipe", 14, 38);

      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.text(`Customer: ${getCustomerName()}`, 14, 45);
      doc.text(`Color: ${getColorName()}`, 14, 50);
      doc.text(`Lab No: ${getLabCode()}`, 14, 55);

      const tableColumn = ["Stage / Type", "Item Name", "Quantity (KG)", "Rate (Rs)", "Amount (Rs)"];
      const tableRows: any[][] = [];

      computedStages.forEach((stage, sIdx) => {
        if (stage.items.length === 0) return;

        tableRows.push([
          { content: `${sIdx + 1}. ${stage.stageName}`, colSpan: 5, styles: { fillColor: [226, 232, 240], fontStyle: 'bold', halign: 'left' } }
        ]);

        stage.items.forEach(item => {
          tableRows.push([
            item.type.charAt(0).toUpperCase() + item.type.slice(1),
            item.itemName || "—",
            formatExportNumber(Number(item.quantity || 0)),
            formatExportNumber(Number(item.rate || 0)),
            formatExportNumber(item.amount)
          ]);
        });

        tableRows.push([
          { content: `${stage.stageName} Total`, colSpan: 4, styles: { halign: 'right', fontStyle: 'bold' } },
          { content: formatExportNumber(stage.stageTotal), styles: { halign: 'right', fontStyle: 'bold' } }
        ]);
      });

      tableRows.push([
        { content: 'Chemical Total', colSpan: 4, styles: { halign: 'right' } },
        { content: formatExportNumber(totalChemicalCost), styles: { halign: 'right' } }
      ]);
      tableRows.push([
        { content: 'Dye Total', colSpan: 4, styles: { halign: 'right' } },
        { content: formatExportNumber(totalDyeCost), styles: { halign: 'right' } }
      ]);
      tableRows.push([
        { content: 'Grand Total Cost', colSpan: 4, styles: { halign: 'right', fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [146, 64, 14] } },
        { content: formatExportNumber(grandTotal), styles: { halign: 'right', fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [146, 64, 14] } }
      ]);

      autoTable(doc, {
        head: [tableColumn],
        body: tableRows,
        startY: 60,
        theme: 'grid',
        styles: {
          fontSize: 9,
          overflow: 'linebreak',
          cellPadding: 4
        },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: 20,
          fontStyle: 'bold'
        },
        columnStyles: {
          0: { cellWidth: 35 },
          1: { cellWidth: 'auto' },
          2: { halign: 'right', cellWidth: 30 },
          3: { halign: 'right', cellWidth: 30 },
          4: { halign: 'right', cellWidth: 35 }
        }
      });

      const generateY = (doc as any).lastAutoTable?.finalY || 55;
      doc.setFontSize(8);
      doc.setTextColor(150);
      doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, generateY + 10);

      doc.save(`Rate_Calculation_${getColorName()}.pdf`);
      addToast('success', 'Exported to PDF successfully!');
    } catch (err) {
      addToast('error', 'Failed to export to PDF');
    }
  };


  /* build color/lab options */
  const colorLabOptions: { value: string; label: string; group: string }[] = [
    ...colors.map((c) => ({ value: c.colorName, label: c.colorName, group: 'Colors' })),
    ...labs.map((l) => ({
      value: l.labCode || l.labName || String(l.labMasterId),
      label: `${l.labCode || l.labName} ${l.colorMaster?.colorName ? '(' + l.colorMaster.colorName + ')' : ''}`,
      group: 'Labs',
    })),
  ];

  return (
    <>
      <Header
        title="Ganapathy Process"
        breadcrumbs={[
          { label: 'Calculator' },
          { label: 'Rate Calculator', active: true },
        ]}
        showSearch={false}
      />
      <div className="page-content">
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '8px' }}>
          <h1 className="page-title" style={{ fontSize: '26px' }}>Rate Calculator</h1>
        </div>

        <div className="page-grid-wide" style={{ gridTemplateColumns: '1fr 300px' }}>
          {/* ═══ LEFT: Parameters + Stages ═══ */}
          <div>
            {/* Calculation Parameters */}
            <div className="rc-params-card">
              <div className="rc-params-header">
                <div className="rc-params-title">
                  <BarChart3 size={22} color="var(--color-primary)" />
                  Calculation Parameters
                </div>
                <span style={{ fontSize: '12px', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 600 }}>Recipe Config</span>
              </div>

              <div className="rc-params-grid">
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Select Customer</label>
                  <select className="form-select" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                    <option value="">Select Customer</option>
                    {customers.map((c) => (
                      <option key={c.customerId} value={c.customerId}>{c.customerName}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Color Selection</label>
                  <select
                    className="form-select"
                    value={selectedColorId || ''}
                    onChange={(e) => {
                      setSelectedColorId(Number(e.target.value));
                      setSelectedLabId(null);
                    }}
                    disabled={customerOrders.length === 0}
                  >
                    <option value="">Select Color</option>
                    {colorsFromCustomerOrders.map((c) => (
                      <option key={c.colorMasterId} value={c.colorMasterId}>
                        {c.colorName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Lab Number</label>
                  <select
                    className="form-select"
                    value={selectedLabId || ''}
                    onChange={(e) => setSelectedLabId(Number(e.target.value))}
                    disabled={!selectedColorId}
                  >
                    <option value="">{selectedColorId ? 'Select Lab' : 'Select color first...'}</option>
                    {labs.filter(l => l.colorMasterId === selectedColorId).map((l) => (
                      <option key={l.labMasterId} value={l.labMasterId}>{l.labCode || l.labName}</option>
                    ))}
                  </select>
                </div>
                 <button
                className="rc-calculate-btn"
                onClick={handleCalculate}
                disabled={calculating}
              >
                {calculating ? (
                  <>
                    <div className="spinner spinner-sm" style={{ borderTopColor: '#fff', borderColor: 'rgba(255,255,255,0.3)' }} />
                    Calculating...
                  </>
                ) : (
                  <>
                    <Calculator size={20} />
                   CALCULATE
                  </>
                )}
              </button>
              </div>

             
            </div>

            {/* Loading State */}
            {calculating && <LoadingSpinner />}

            {/* Editable Stages Sections */}
            {hasCalculated && (
              <div className="stages-container">
                {computedStages.length === 0 ? (
                  <div className="empty-state">
                    <p>No process stages loaded.</p>
                    <button className="btn btn-primary" style={{ marginTop: '16px' }} onClick={handleAddStage}>
                      <Plus size={16} /> Add Process Stage
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                    {computedStages.map((stage, idx) => (
                      <div key={stage.id} className="rc-stage-card card" style={{ padding: 0, overflow: 'hidden', animationDelay: `${idx * 100}ms` }}>

                        {/* Stage Header */}
                        <div
                          className="stage-header"
                          style={{
                            padding: '16px 20px',
                            background: '#f8fafc',
                            borderBottom: stage.collapsed ? 'none' : '1px solid var(--color-border)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            cursor: 'pointer'
                          }}
                          onClick={() => toggleStageCollapse(stage.id)}
                        >
                          <div onClick={(e) => e.stopPropagation()} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <select
                              className="form-select"
                              value={stage.stageId || ""}
                              onChange={e => handleStageNameChange(stage.id, e.target.value)}
                              style={{ margin: 0, padding: '4px 8px', fontSize: '16px', fontWeight: 600, width: '300px' }}
                            >
                              <option value="" disabled>Select Process Stage</option>
                              {allProcessStages
                                // Filter out stages selected elsewhere (but keep own selection visible)
                                .filter(ps => !selectedStageIds.includes(ps.stageId!) || ps.stageId === stage.stageId)
                                .map(ps => (
                                  <option key={ps.stageId} value={ps.stageId}>{ps.stageName}</option>
                                ))
                              }
                            </select>

                            <div className="rc-stage-badges">
                              {stage.stageChemicalCost > 0 && (
                                <span className="rc-stage-badge">Chemicals: {formatCurrency(stage.stageChemicalCost)}</span>
                              )}
                              {stage.stageDyeCost > 0 && (
                                <span className="rc-stage-badge">Dyes: {formatCurrency(stage.stageDyeCost)}</span>
                              )}
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <span className="badge" style={{ backgroundColor: '#e2e8f0', color: '#475569' }}>
                              {stage.items.length} Items
                            </span>
                            {stage.collapsed ? <ChevronDown size={20} color="#64748b" /> : <ChevronUp size={20} color="#64748b" />}
                            <button className="action-btn danger" style={{ marginLeft: '8px' }} onClick={(e) => { e.stopPropagation(); handleRemoveStage(stage.id); }} title="Remove Stage">
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>

                        {/* Stage Content */}
                        {!stage.collapsed && (
                          <div className="stage-body">
                            {stage.items.length > 0 ? (
                              <table className="spreadsheet-table">
                                <thead>
                                  <tr>
                                    <th style={{ width: '120px' }}>Type</th>
                                    <th>Item</th>
                                    <th style={{ width: '80px' }}>%</th>
                                    <th style={{ width: '100px' }}>Qty (KG)</th>
                                    <th style={{ width: '100px' }}>Rate (₹)</th>
                                    <th style={{ width: '120px', textAlign: 'right', paddingRight: '16px' }}>Amount (₹)</th>
                                    <th style={{ width: '40px', textAlign: 'center' }}></th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {stage.items.map((item, itemIdx) => (
                                    <tr key={item.id}>
                                      <td>
                                        <select
                                          className="spreadsheet-input"
                                          id={`${stage.id}-${itemIdx}-type`}
                                          value={item.type}
                                          onChange={(e) => handleItemChange(stage.id, item.id, 'type', e.target.value)}
                                          onKeyDown={e => handleKeyDown(e, stage.id, itemIdx, 'type')}
                                        >
                                          <option value="chemical">Chemical</option>
                                          <option value="dye">Dye</option>
                                        </select>
                                      </td>
                                      <td>
                                        <SearchableItemSelect
                                          options={item.type === 'chemical' ? chemicalOptions : dyeOptions}
                                          value={item.itemId}
                                          onChange={(id, name) => {
                                            handleItemChange(stage.id, item.id, 'itemId', id);
                                          }}
                                          placeholder={`Select ${item.type === 'dye' ? 'Dye' : 'Chemical'}`}
                                          id={`${stage.id}-${itemIdx}-item`}
                                          onKeyDown={e => handleKeyDown(e, stage.id, itemIdx, 'item')}
                                        />
                                      </td>
                                      <td>
                                        <input
                                          type="number"
                                          className="spreadsheet-input"
                                          id={`${stage.id}-${itemIdx}-pct`}
                                          placeholder="—"
                                          value={item.percentage}
                                          onChange={(e) => handleItemChange(stage.id, item.id, 'percentage', e.target.value)}
                                          onKeyDown={e => handleKeyDown(e, stage.id, itemIdx, 'pct')}
                                        />
                                      </td>
                                      <td>
                                        <input
                                          type="number"
                                          className="spreadsheet-input"
                                          id={`${stage.id}-${itemIdx}-qty`}
                                          placeholder="0.00"
                                          value={item.quantity}
                                          onChange={(e) => handleItemChange(stage.id, item.id, 'quantity', e.target.value)}
                                          onKeyDown={e => handleKeyDown(e, stage.id, itemIdx, 'qty')}
                                        />
                                      </td>
                                      <td>
                                        <input
                                          type="number"
                                          className="spreadsheet-input"
                                          id={`${stage.id}-${itemIdx}-rate`}
                                          placeholder="0.00"
                                          value={item.rate}
                                          onChange={(e) => handleItemChange(stage.id, item.id, 'rate', e.target.value)}
                                          onKeyDown={e => handleKeyDown(e, stage.id, itemIdx, 'rate')}
                                        />
                                      </td>
                                      <td style={{ textAlign: 'right', fontWeight: 600, paddingRight: '16px', fontSize: '13px' }}>
                                        {formatNumber(item.amount)}
                                      </td>
                                      <td style={{ textAlign: 'center' }}>
                                        <button
                                          className="action-btn danger"
                                          style={{ width: '24px', height: '24px', padding: 0 }}
                                          title="Remove Row"
                                          onClick={() => handleRemoveRow(stage.id, item.id)}
                                        >
                                          <Trash2 size={14} />
                                        </button>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            ) : (
                              <div style={{ padding: '20px' }}>
                                <p style={{ color: '#64748b', fontSize: '14px' }}>No items in this stage.</p>
                              </div>
                            )}

                            <div style={{ padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <button
                                className="btn btn-secondary"
                                style={{ fontSize: '13px', padding: '6px 12px' }}
                                onClick={() => {
                                  handleAddRow(stage.id);
                                  setTimeout(() => {
                                    document.getElementById(`${stage.id}-${stage.items.length}-type`)?.focus();
                                  }, 50);
                                }}
                              >
                                <Plus size={16} /> Add Chemical/Dye
                              </button>

                              <div className="rc-stage-total" style={{ margin: 0, background: 'transparent' }}>
                                <span className="rc-stage-total-label">Stage Total</span>
                                <span className="rc-stage-total-value">{formatCurrency(stage.stageTotal)}</span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}

                    <div style={{ display: 'flex', justifyContent: 'center', marginTop: '8px' }}>
                      <button className="btn btn-secondary" onClick={handleAddStage}>
                        <Plus size={16} /> Add Another Process Stage
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* No result yet message */}
            {!hasCalculated && !calculating && (
              <div className="card" style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--color-text-muted)' }}>
                <Calculator size={48} style={{ margin: '0 auto 16px', opacity: 0.3 }} />
                <p style={{ fontSize: '16px', fontWeight: 600, marginBottom: '8px', color: 'var(--color-text-secondary)' }}>
                  Ready to Calculate
                </p>
                <p style={{ fontSize: '13px' }}>
                  Select a customer and color/lab to generate the dyeing recipe. You can customize the stages dynamically.
                </p>
              </div>
            )}
          </div>

          {/* ═══ RIGHT: Cost Summary Sidebar ═══ */}
          <div className='rc-cost-summary-main' style={{ display: 'flex', flexDirection: 'column', gap: '16px', position: 'sticky', top: '80px' }}> 
            {/* Cost Summary */}
            <div className="rc-cost-summary">
              <div className="rc-cost-header">
                <h3>Total Recipe Cost</h3>
              </div>
              <div className="rc-cost-body">
                {hasCalculated ? (
                  <>
                    <div className="rc-cost-row">
                      <span className="rc-cost-label">Chemical Cost</span>
                      <span className="rc-cost-value">{formatCurrency(totalChemicalCost)}</span>
                    </div>
                    <div className="rc-cost-row">
                      <span className="rc-cost-label">Dye Cost</span>
                      <span className="rc-cost-value">{formatCurrency(totalDyeCost)}</span>
                    </div>
                    
                    <hr className="rc-cost-divider" />
                    <div className="rc-grand-total-label">Grand Total</div>
                    <div className="rc-grand-total-value">
                      {formatCurrency(grandTotal)}
                      <span className="rc-grand-total-currency">INR</span>
                    </div>
                  </>
                ) : (
                  <div style={{ textAlign: 'center', padding: '20px 0', color: 'var(--color-text-muted)', fontSize: '13px' }}>
                    <p>No calculation yet</p>
                  </div>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="rc-sidebar-actions">
              <button className="btn btn-secondary btn-full" disabled={!hasCalculated} onClick={() => setShowPreview(true)}>
                <Eye size={16} /> Preview Recipe
              </button>
              <button className="btn btn-secondary btn-full" disabled={!hasCalculated} onClick={exportToPdf}>
                <FileText size={16} /> Export to PDF
              </button>
              <button className="btn btn-success btn-full" disabled={!hasCalculated} onClick={exportToExcel}>
                <FileSpreadsheet size={16} /> Export to Excel
              </button>
            </div>

          </div>
        </div>
      </div>

      {/* Preview Modal */}
      {showPreview && (
        <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }} onClick={() => setShowPreview(false)}>
          <div className="modal-content" style={{ background: '#fff', borderRadius: '8px', width: '100%', maxWidth: '1000px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', borderBottom: '1px solid #e2e8f0' }}>
              <h2 style={{ margin: 0, fontSize: '18px', display: 'flex', alignItems: 'center', gap: '8px' }}><Eye size={20} color="var(--color-primary)" /> Recipe Preview</h2>
              <button onClick={() => setShowPreview(false)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', color: '#64748b' }}>
                <X size={24} />
              </button>
            </div>

            <div style={{ overflowY: 'auto', padding: '16px', flex: 1, background: '#f8fafc' }}>
              <RateCalculatorPreview
                customerName={getCustomerName()}
                colorName={getColorName()}
                labName=""
                computedStages={computedStages}
                totalChemicalCost={totalChemicalCost}
                totalDyeCost={totalDyeCost}
                grandTotal={grandTotal}
              />
            </div>

            <div style={{ padding: '16px 24px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: '12px', background: '#fff', borderRadius: '0 0 8px 8px' }}>
              <button className="btn btn-secondary" onClick={() => setShowPreview(false)}>Close</button>
              <button className="btn btn-secondary" onClick={exportToPdf}><FileText size={16} /> Export PDF</button>
              <button className="btn btn-success" onClick={exportToExcel}><FileSpreadsheet size={16} /> Export Excel</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
