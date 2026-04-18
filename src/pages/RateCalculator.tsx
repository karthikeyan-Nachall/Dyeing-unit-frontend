import { useEffect, useState, useMemo } from 'react';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import {
  customerService,
  colorService,
  mlrService,
  rateCalculatorService,
  processStageService,
  chemicalService,
  dyeService,
  orderService
} from '../services/api';
import type {
  CustomerMaster,
  ColorMaster,
  MlrMaster,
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
  X,
  History,
  Clock,
  Pencil,
  Search,
  Download
} from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import RateCalculatorPreview from '../components/RateCalculatorPreview';
import SearchableItemSelect from '../components/SearchableItemSelect';
import RecipeEditor from '../components/RecipeEditor';
import type { StageData as EditorStageData } from '../components/RecipeEditor';
import type { SelectOption } from '../components/SearchableItemSelect';

function normalizeOrderColorIds(raw: unknown): number[] {
  if (!raw || !Array.isArray(raw)) return [];
  return raw.map((x) => Number(x)).filter((n) => !Number.isNaN(n));
}

/** Union of colors from orders: persisted color_master_ids plus mlr-linked color. */
function colorMasterIdsFromOrders(orders: Order[]): number[] {
  const set = new Set<number>();
  for (const o of orders) {
    normalizeOrderColorIds((o as Order).colorMasterIds).forEach((id) => set.add(id));
    const mlrC = o.mlrMaster?.colorMasterId;
    if (mlrC != null) set.add(Number(mlrC));
  }
  return Array.from(set).sort((a, b) => a - b);
}

/** Amount for one saved recipe line (preview / PDF / totals). */
function lineAmountFromRecipeItem(item: any): number {
  if (item?.amount != null && item.amount !== '') {
    const a = Number(item.amount);
    if (!Number.isNaN(a)) return a;
  }
  return Number(item.quantity || 0) * Number(item.rate || 0);
}

/** Sum chemical vs dye cost from a persisted quotation `recipe` array. */
function chemicalDyeTotalsFromRecipe(recipe: any[]): {
  totalChemicalCost: number;
  totalDyeCost: number;
} {
  let totalChemicalCost = 0;
  let totalDyeCost = 0;
  for (const stage of recipe || []) {
    for (const item of stage.items || []) {
      const amt = lineAmountFromRecipeItem(item);
      const t = String(item.type || '').toLowerCase();
      if (t === 'dye') totalDyeCost += amt;
      else if (t === 'chemical') totalChemicalCost += amt;
    }
  }
  return { totalChemicalCost, totalDyeCost };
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
  const [mlrs, setMlrs] = useState<MlrMaster[]>([]);

  const [chemicals, setChemicals] = useState<ChemicalMaster[]>([]);
  const [dyes, setDyes] = useState<DyeMaster[]>([]);
  const [allProcessStages, setAllProcessStages] = useState<ProcessStageMaster[]>([]);

  /* form state */
  const [customerId, setCustomerId] = useState<string>('');
  const [customerOrders, setCustomerOrders] = useState<Order[]>([]);
  const [selectedColorId, setSelectedColorId] = useState<number | null>(null);
  const [selectedMlrId, setSelectedMlrId] = useState<number | null>(null);

  /* editable stages state */
  const [stages, setStages] = useState<StageData[]>([]);
  const [hasCalculated, setHasCalculated] = useState(false);

  /* loading state */
  const [calculating, setCalculating] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showQuoHistory, setShowQuoHistory] = useState(false);
  const [previewingQuo, setPreviewingQuo] = useState<Order | null>(null);
  const [editingQuoId, setEditingQuoId] = useState<number | null>(null);
  const [pendingQuoToLoad, setPendingQuoToLoad] = useState<Order | null>(null);
  const [showEditChoice, setShowEditChoice] = useState(false);
  const [saveAsNewAfterEdit, setSaveAsNewAfterEdit] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editModalStages, setEditModalStages] = useState<EditorStageData[]>([]);
  const [editModalOrder, setEditModalOrder] = useState<Order | null>(null);
  const [quoSearchTerm, setQuoSearchTerm] = useState('');

  const formatDateTime = (dateVal?: string | Date | number) => {
    if (!dateVal) return '—';
    
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return '—';

      // FIX: The pg driver reads TIMESTAMP WITHOUT TIMEZONE as local IST time,
      // subtracting 5:30h when converting to UTC. This means the API value
      // is off by -5:30h. Add 5:30h to recover the real UTC, then let
      // toLocaleString convert real UTC → IST (+5:30h again).
      const corrected = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));

      return corrected.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
        timeZone: 'Asia/Kolkata'
      });
    } catch (e) {
      return '—';
    }
  };

  const loadCustomerOrders = async (custId: number) => {
    setLoadingOrders(true);
    try {
      const ords = await orderService.getAll({
        where: { customerId: custId },
        include: [
          { relation: 'customer' },
          {
            relation: 'mlrMaster',
            scope: { include: [{ relation: 'colorMaster' }] }
          }
        ]
      });
      setCustomerOrders(ords);
      return ords;
    } catch (err) {
      console.error('Failed to fetch orders:', err);
      return [];
    } finally {
      setLoadingOrders(false);
    }
  };


  /* load master data */
  useEffect(() => {
    customerService.getAll().then(data => setCustomers(data.filter(x => x.isActive !== false))).catch(() => { });
    colorService.getAll().then(data => setColors(data.filter(x => x.isActive !== false))).catch(() => { });
    mlrService.getAll().then(data => setMlrs(data.filter(x => x.isActive !== false))).catch(() => { });

    // Fetch newly required masters for dynamic editing
    chemicalService.getAll({ order: ['chemicalName ASC'], include: [{ relation: 'brand' }] }).then(data => setChemicals(data.filter(x => x.isActive !== false))).catch(() => { });
    dyeService.getAll({ order: ['dyeName ASC'], include: [{ relation: 'brand' }] }).then(data => setDyes(data.filter(x => x.isActive !== false))).catch(() => { });
    processStageService.getAll().then(data => setAllProcessStages(data.filter(x => x.isActive !== false))).catch(() => { });
  }, []);

  /* Fetch orders when customer changes */
  useEffect(() => {
    if (customerId) {
      loadCustomerOrders(Number(customerId));
    } else {
      setCustomerOrders([]);
    }
    setSelectedColorId(null);
    setSelectedMlrId(null);
  }, [customerId]);

  const [loadingOrders, setLoadingOrders] = useState(false);
  
  /* Auto-select latest MLR when color changes */
  useEffect(() => {
    if (selectedColorId) {
      const filteredMlrs = mlrs.filter(m => Number(m.colorMasterId) === Number(selectedColorId));
      if (filteredMlrs.length > 0) {
        const latestMlr = [...filteredMlrs].sort((a, b) => (b.id || 0) - (a.id || 0))[0];
        setSelectedMlrId(latestMlr.id || null);
      } else {
        setSelectedMlrId(null);
      }
    } else {
      setSelectedMlrId(null);
    }
  }, [selectedColorId, mlrs]);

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
    if (!selectedMlrId) {
      addToast('error', 'Please select an MLR number');
      return;
    }

    setCalculating(true);

    try {
      const payload: any = {
        customer_id: Number(customerId),
        mlr_id: selectedMlrId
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

  const [savingQuotation, setSavingQuotation] = useState(false);
  const getQuotationPayload = () => ({
    customerId: Number(customerId),
    colorMasterIds: selectedColorId ? [selectedColorId] : [],
    mlrId: selectedMlrId!,
    totalCost: grandTotal,
    costBreakdown: computedStages.map(s => ({
      stage: s.stageName,
      cost: s.stageTotal
    })),
    recipe: stages
  });
  const handleSaveQuotation = async () => {
    if (!customerId || !selectedMlrId) return;

    if (editingQuoId && !saveAsNewAfterEdit) {
      performUpdateQuotation();
    } else {
      performSaveNewQuotation();
    }
  };

  const performSaveNewQuotation = async (passedStages?: any[], totals?: any) => {
    setSavingQuotation(true);
    setShowEditChoice(false);
    try {
      const payload = {
        ...getQuotationPayload(),
        recipe: passedStages || stages,
        totalCost: totals?.grandTotal ?? grandTotal,
        costBreakdown: totals 
          ? (passedStages || stages).map((s: any) => ({ 
              stage: s.stageName, 
              cost: s.stageTotal || 0 
            }))
          : getQuotationPayload().costBreakdown
      };
      await orderService.createQuotation(payload);
      addToast('success', 'Quotation saved as a new record');
      if (customerId) loadCustomerOrders(Number(customerId));
      // Reset edit mode after saving as new
      setEditingQuoId(null);
      setSaveAsNewAfterEdit(false);
    } catch (err: any) {
      addToast('error', 'Failed to save quotation');
    } finally {
      setSavingQuotation(false);
    }
  };

  const performUpdateQuotation = async (passedStages?: any[], totals?: any) => {
    if (!editingQuoId) return;
    setSavingQuotation(true);
    setShowEditChoice(false);
    try {
      const payload = {
        ...getQuotationPayload(),
        recipe: passedStages || stages,
        totalCost: totals?.grandTotal ?? grandTotal,
        costBreakdown: totals 
          ? (passedStages || stages).map((s: any) => ({ 
              stage: s.stageName, 
              cost: s.stageTotal || 0 
            }))
          : getQuotationPayload().costBreakdown
      };
      await orderService.patch(editingQuoId, payload as any);
      addToast('success', 'Quotation updated successfully');
      if (customerId) loadCustomerOrders(Number(customerId));
    } catch (err: any) {
      addToast('error', 'Failed to update quotation');
    } finally {
      setSavingQuotation(false);
    }
  };

  const handleLoadQuotation = (q: Order) => {
    if (!q.recipe || !Array.isArray(q.recipe)) {
      addToast('error', 'No recipe data found in this quotation');
      return;
    }
    setPendingQuoToLoad(q);
    setShowEditChoice(true);
  };

  const confirmLoadAndOption = (asNew: boolean) => {
    const q = pendingQuoToLoad;
    if (!q) return;

    setEditingQuoId(q.id!);
    setSaveAsNewAfterEdit(asNew);
    setEditModalStages(JSON.parse(JSON.stringify(q.recipe)));
    setEditModalOrder(q);
    
    setIsEditModalOpen(true);
    setShowQuoHistory(false);
    setShowEditChoice(false);
    setPendingQuoToLoad(null);
    addToast('success', `Editing quotation: ${q.orderNo}`);
  };

  const handleModalSave = async (updatedStages: EditorStageData[], totals: any) => {
    if (!editingQuoId) return;
    setSavingQuotation(true);
    try {
      const payload = {
        customerId: editModalOrder?.customerId || Number(customerId),
        colorMasterIds: editModalOrder?.colorMasterIds || [],
        mlrId: editModalOrder?.mlrId || 0,
        totalCost: totals.grandTotal,
        costBreakdown: updatedStages.map(s => ({ stage: s.stageName, cost: (s as any).stageTotal })),
        recipe: updatedStages
      };

      if (saveAsNewAfterEdit) {
        await orderService.createQuotation(payload as any);
        addToast('success', 'Quotation duplicated successfully');
      } else {
        await orderService.patch(editingQuoId, payload as any);
        addToast('success', 'Quotation updated successfully');
      }

      setIsEditModalOpen(false);
      setEditingQuoId(null);
      if (customerId) loadCustomerOrders(Number(customerId));
    } catch (err) {
      addToast('error', 'Failed to save quotation changes');
    } finally {
      setSavingQuotation(false);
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

  const getMlrCode = () => {
    if (!selectedMlrId) return 'N/A';
    const mlr = mlrs.find(m => m.id === selectedMlrId);
    return mlr?.mlrCode || '—';
  }

  const getCustomerName = () => {
    return customers.find(c => c.customerId === Number(customerId))?.customerName || 'N/A';
  }
  const getColorName = () => {
    if (!selectedColorId) return 'N/A';
    return colors.find(c => c.colorMasterId === selectedColorId)?.colorName || 'N/A';
  }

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
      wsData.push(["Customer:", getCustomerName(), "", "Color:", getColorName(), "MLR No:", getMlrCode()]);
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
    exportToPdfWithData({
      customerId: Number(customerId),
      colorMasterId: selectedColorId!,
      mlrId: selectedMlrId!,
      orderNo: 'Recipe',
      createdAt: new Date().toISOString(),
      computedStages,
      totalChemicalCost,
      totalDyeCost,
      grandTotal
    });
  };

  const exportToPdfWithData = (data: {
    customerId: number,
    colorMasterId: number,
    mlrId: number,
    orderNo?: string,
    createdAt?: string,
    computedStages: any[],
    totalChemicalCost: number,
    totalDyeCost: number,
    grandTotal: number
  }) => {
    try {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.width;

      const custName = customers.find(c => c.customerId === data.customerId)?.customerName || 'N/A';
      const colName = colors.find(c => c.colorMasterId === data.colorMasterId)?.colorName || 'N/A';
      const mlrCode = mlrs.find(m => m.id === data.mlrId)?.mlrCode || '—';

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
      doc.text(`Customer: ${custName}`, 14, 45);
      doc.text(`Color: ${colName}`, 14, 50);
      doc.text(`MLR No: ${mlrCode}`, 14, 55);
      doc.text(`Quo No: ${data.orderNo || '—'}`, pageWidth - 60, 45);
      doc.text(`Date: ${formatDateTime(data.createdAt)}`, pageWidth - 60, 50);

      const tableColumn = ["Stage / Type", "Item Name", "Quantity (KG)", "Rate (Rs)", "Amount (Rs)"];
      const tableRows: any[][] = [];

      data.computedStages.forEach((stage, sIdx) => {
        if (stage.items.length === 0) return;

        tableRows.push([
          { 
            content: `${sIdx + 1}. ${stage.stageName}`, 
            colSpan: 5, 
            styles: { fillColor: [241, 245, 249], fontStyle: 'bold', halign: 'left' } 
          }
        ]);

        stage.items.forEach((item: any) => {
          tableRows.push([
            item.type.charAt(0).toUpperCase() + item.type.slice(1),
            item.itemName || "—",
            formatExportNumber(Number(item.quantity || 0)),
            formatExportNumber(Number(item.rate || 0)),
            formatExportNumber(item.amount || (Number(item.quantity || 0) * Number(item.rate || 0)))
          ]);
        });

        tableRows.push([
          { content: `${stage.stageName} Total`, colSpan: 4, styles: { halign: 'right', fontStyle: 'bold' } },
          { content: formatExportNumber(stage.stageTotal || 0), styles: { halign: 'right', fontStyle: 'bold' } }
        ]);
      });

      tableRows.push([
        { content: 'Chemical Total', colSpan: 4, styles: { halign: 'right' } },
        { content: formatExportNumber(data.totalChemicalCost || 0), styles: { halign: 'right' } }
      ]);
      tableRows.push([
        { content: 'Dye Total', colSpan: 4, styles: { halign: 'right' } },
        { content: formatExportNumber(data.totalDyeCost || 0), styles: { halign: 'right' } }
      ]);
      tableRows.push([
        { content: 'Grand Total Cost', colSpan: 4, styles: { halign: 'right', fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [146, 64, 14] } },
        { content: formatExportNumber(data.grandTotal || 0), styles: { halign: 'right', fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [146, 64, 14] } }
      ]);

      autoTable(doc, {
        head: [tableColumn],
        body: tableRows,
        startY: 60,
        theme: 'grid',
        styles: { fontSize: 9, cellPadding: 4 },
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
        columnStyles: {
          2: { halign: 'right' },
          3: { halign: 'right' },
          4: { halign: 'right' }
        }
      });

      const finalY = (doc as any).lastAutoTable?.finalY || 60;
      doc.setFontSize(8);
      doc.setTextColor(150);
      doc.text(`Generated (IST): ${new Date().toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hour12: true })}`, 14, finalY + 10);

      doc.save(`Quotation_${data.orderNo || 'Recipe'}.pdf`);
      addToast('success', 'Exported to PDF successfully!');
    } catch (err) {
      console.error(err);
      addToast('error', 'Failed to export to PDF');
    }
  };


  /* build color/mlr options */
  const colorMlrOptions: { value: string; label: string; group: string }[] = [
    ...colors.map((c) => ({ value: c.colorName, label: c.colorName, group: 'Colors' })),
    ...mlrs.map((m) => ({
      value: String(m.id),
      label: `${m.mlrCode} ${m.colorMaster?.colorName ? '(' + m.colorMaster.colorName + ')' : ''}`,
      group: 'MLRs',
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
                <div className="rc-params-title" style={{ color: '#1e293b', fontWeight: 800 }}>
                  <BarChart3 size={20} />
                  Calculation Parameters
                </div>
                <span style={{ fontSize: '11px', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 800 }}>Recipe Config</span>
              </div>

              <div className="rc-params-grid" style={{ padding: '24px', display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 180px', gap: '20px', alignItems: 'end' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ color: '#94a3b8', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', marginBottom: '8px', display: 'block' }}>Select Customer</label>
                  <select className="form-select" value={customerId} onChange={(e) => setCustomerId(e.target.value)} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px 12px', fontSize: '14px', fontWeight: 600, color: '#1e293b' }}>
                    <option value="">Select Customer</option>
                    {customers.map((c) => (
                      <option key={c.customerId} value={c.customerId}>{c.customerName}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ color: '#94a3b8', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', marginBottom: '8px', display: 'block' }}>Color Selection</label>
                  <select
                    className="form-select"
                    value={selectedColorId || ''}
                    onChange={(e) => {
                      setSelectedColorId(Number(e.target.value));
                      setSelectedMlrId(null);
                    }}
                    disabled={customerOrders.length === 0}
                    style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px 12px', fontSize: '14px', fontWeight: 600, color: '#1e293b' }}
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
                  <label className="form-label" style={{ color: '#94a3b8', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', marginBottom: '8px', display: 'block' }}>MLR Number</label>
                  <select
                    className="form-select"
                    value={selectedMlrId || ''}
                    onChange={(e) => setSelectedMlrId(Number(e.target.value))}
                    disabled={!selectedColorId}
                    style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px 12px', fontSize: '14px', fontWeight: 600, color: '#1e293b' }}
                  >
                    <option value="">{selectedColorId ? 'Select MLR' : 'Select color first...'}</option>
                    {mlrs.filter(m => m.colorMasterId === selectedColorId).map((m) => (
                      <option key={m.id} value={m.id}>{m.mlrCode}</option>
                    ))}
                  </select>
                </div>
                 <button
                  className="rc-calculate-btn"
                  onClick={handleCalculate}
                  disabled={calculating}
                  style={{ 
                    background: '#1e293b', 
                    color: '#ffffff', 
                    border: 'none', 
                    borderRadius: '8px', 
                    padding: '0 24px', 
                    height: '46px', 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'center', 
                    gap: '12px',
                    fontSize: '14px',
                    fontWeight: 800,
                    letterSpacing: '0.5px',
                    textTransform: 'uppercase',
                    cursor: 'pointer',
                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                  }}
                >
                  {calculating ? (
                    '...'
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

            {/* New Calculation Results & Spreadsheet */}
            {hasCalculated && (
              <div className="calculation-results" style={{ marginTop: '24px' }}>
                <RecipeEditor
                  stages={stages as any}
                  onChange={(updatedStages) => setStages(updatedStages as any)}
                  chemicals={chemicals}
                  dyes={dyes}
                  allProcessStages={allProcessStages}
                  customerName={getCustomerName()}
                  colorName={getColorName()}
                  mlrCode={getMlrCode()}
                  onSave={(updatedStages, totals) => {
                    performSaveNewQuotation(updatedStages, totals);
                  }}
                  onCancel={() => {
                    setStages([]);
                    setHasCalculated(false);
                  }}
                  isSaving={savingQuotation}
                  saveButtonText="Save as Quotation"
                  showSummarySideBar={false}
                />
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
                  Select a customer and color/MLR to generate the dyeing recipe. You can customize the stages dynamically.
                </p>
              </div>
            )}
          </div>


            {/* ═══ RIGHT: Sticky Actions & Summary ═══ */}
            <div style={{ position: 'sticky', top: '80px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              {/* Total Recipe Cost Summary */}
              <div className="rc-summary-card" style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}>
                <div style={{ background: 'var(--color-primary)', color: '#fff', padding: '20px', textAlign: 'center' }}>
                  <div style={{ textTransform: 'uppercase', fontSize: '11px', fontWeight: 700, letterSpacing: '1px', opacity: 0.8, marginBottom: '4px' }}>Total Recipe Cost</div>
                  <div style={{ fontSize: '28px', fontWeight: 800 }}>{formatCurrency(grandTotal)}</div>
                </div>
                
                <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid #f1f5f9' }}>
                     <span style={{ color: '#64748b', fontSize: '13px', fontWeight: 500 }}>Chemical Cost</span>
                     <span style={{ fontWeight: 700, color: '#1e293b' }}>{formatCurrency(totalChemicalCost)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                     <span style={{ color: '#64748b', fontSize: '13px', fontWeight: 500 }}>Dye Cost</span>
                     <span style={{ fontWeight: 700, color: '#1e293b' }}>{formatCurrency(totalDyeCost)}</span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="rc-sidebar-actions" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <button
                  className="btn btn-primary btn-full"
                  style={{ background: 'var(--color-success)', borderColor: 'var(--color-success)' }}
                  onClick={handleSaveQuotation}
                  disabled={savingQuotation || !hasCalculated}
                >
                  <Save size={16} /> {savingQuotation ? 'Saving...' : 'Save as Quotation'}
                </button>
                {customerId && (
                  <button
                    className="btn btn-secondary btn-full"
                    onClick={() => setShowQuoHistory(true)}
                  >
                    <History size={16} /> Quotation History
                  </button>
                )}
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
                labCode={getMlrCode()}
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

      {/* Quotation History Modal */}
      {showQuoHistory && (
        <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }} onClick={() => setShowQuoHistory(false)}>
          <div className="modal-content" style={{ background: '#fff', borderRadius: '8px', width: '100%', maxWidth: '900px', maxHeight: '80vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', borderBottom: '1px solid #e2e8f0' }}>
              <h2 style={{ margin: 0, fontSize: '18px', display: 'flex', alignItems: 'center', gap: '8px' }}><History size={20} color="var(--color-primary)" /> Quotation History</h2>
              <button onClick={() => setShowQuoHistory(false)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', color: '#64748b' }}>
                <X size={24} />
              </button>
            </div>

            <div style={{ padding: '16px 24px', borderBottom: '1px solid #f1f5f9', background: '#fcfdfe' }}>
              <div style={{ position: 'relative', maxWidth: '300px' }}>
                <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input 
                  type="text" 
                  placeholder="Filter by Quo No..." 
                  value={quoSearchTerm}
                  onChange={(e) => setQuoSearchTerm(e.target.value)}
                  style={{ 
                    width: '100%', 
                    padding: '8px 12px 8px 36px', 
                    fontSize: '14px', 
                    borderRadius: '8px', 
                    border: '1px solid #e2e8f0',
                    outline: 'none'
                  }}
                />
              </div>
            </div>

            <div style={{ overflowY: 'auto', padding: '16px', flex: 1 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Quo No</th>
                    <th>Date</th>
                    <th>MLR No</th>
                    <th>Colors</th>
                    <th>Quoted Price</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const filtered = customerOrders
                      .filter(o => o.orderType === 'QUOTATION')
                      .filter(o => !quoSearchTerm || (o.orderNo && o.orderNo.toLowerCase().includes(quoSearchTerm.toLowerCase())));
                    
                    if (filtered.length === 0) {
                      return (
                        <tr>
                          <td colSpan={6} className="empty-state">No matching quotations found.</td>
                        </tr>
                      );
                    }

                    return filtered.map((q) => (
                      <tr key={q.id}>
                        <td style={{ fontWeight: 700, color: 'var(--color-primary)' }}>{q.orderNo || '—'}</td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '13px' }}>
                            <Clock size={12} color="var(--color-primary)" />
                            {formatDateTime(q.updatedAt || q.createdAt)}
                          </div>
                        </td>
                        <td style={{ fontWeight: 600 }}>{q.mlrMaster?.mlrCode || 'MLR-??'}</td>
                        <td>{q.mlrMaster?.colorMaster?.colorName || '—'}</td>
                        <td style={{ fontWeight: 800, color: 'var(--color-success)' }}>
                          {formatCurrency(q.totalCost)}
                        </td>
                        <td>
                          <div className="action-btns">
                            <button
                              className="action-btn"
                              title="Download PDF"
                              onClick={() => {
                                // Extract required data from historical record
                                const recipe = q.recipe as any[] || [];
                                const breakdown = q.costBreakdown as any[] || [];
                                const { totalChemicalCost: totalChem, totalDyeCost: totalDye } =
                                  chemicalDyeTotalsFromRecipe(recipe);

                                exportToPdfWithData({
                                  customerId: q.customerId,
                                  colorMasterId: q.mlrMaster?.colorMasterId!,
                                  mlrId: q.mlrId!,
                                  orderNo: q.orderNo,
                                  createdAt: q.createdAt,
                                  computedStages: recipe.map(s => ({
                                    ...s,
                                    stageTotal: breakdown.find(cb => cb.stage === s.stageName)?.cost || 0
                                  })),
                                  totalChemicalCost: totalChem,
                                  totalDyeCost: totalDye,
                                  grandTotal: q.totalCost || 0
                                });
                              }}
                            >
                              <Download size={16} />
                            </button>
                            <button 
                              className="action-btn"
                              title="Preview"
                              onClick={() => setPreviewingQuo(q)}
                            >
                              <Eye size={16} />
                            </button>
                            <button 
                              className="action-btn"
                              title="Edit"
                              onClick={() => handleLoadQuotation(q)}
                            >
                              <Pencil size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ));
                  })()}
                </tbody>
              </table>
            </div>

            <div style={{ padding: '16px 24px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', background: '#fff', borderRadius: '0 0 8px 8px' }}>
              <button className="btn btn-secondary" onClick={() => setShowQuoHistory(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* History Preview Modal */}
      {previewingQuo && (
        <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
          <div className="modal-content" style={{ background: '#fff', borderRadius: '8px', width: '100%', maxWidth: '1000px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', borderBottom: '1px solid #e2e8f0' }}>
              <h2 style={{ margin: 0, fontSize: '18px', display: 'flex', alignItems: 'center', gap: '8px' }}><Eye size={20} color="var(--color-primary)" /> Preview Quotation</h2>
              <button onClick={() => setPreviewingQuo(null)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', color: '#64748b' }}>
                <X size={24} />
              </button>
            </div>

            <div style={{ overflowY: 'auto', padding: '16px', flex: 1, background: '#f8fafc' }}>
              {(() => {
                const savedRecipe = previewingQuo.recipe as any[] || [];
                const savedBreakdown = (previewingQuo.costBreakdown as any[]) || [];
                const { totalChemicalCost, totalDyeCost } = chemicalDyeTotalsFromRecipe(savedRecipe);

                const computedStages = savedRecipe.map((stage, idx) => {
                  const breakdown = savedBreakdown.find(cb => cb.stage === stage.stageName) || savedBreakdown[idx];

                  return {
                    id: stage.id || String(idx),
                    stageName: stage.stageName,
                    stageTotal: breakdown?.cost || 0,
                    items: (stage.items || []).map((item: any) => ({
                      ...item,
                      amount: lineAmountFromRecipeItem(item),
                    })),
                  };
                });

                return (
                  <RateCalculatorPreview
                    customerName={previewingQuo.customer?.customerName || 'N/A'}
                    colorName={previewingQuo.mlrMaster?.colorMaster?.colorName || 'N/A'}
                    labCode={previewingQuo.mlrMaster?.mlrCode || 'N/A'}
                    computedStages={computedStages}
                    totalChemicalCost={totalChemicalCost}
                    totalDyeCost={totalDyeCost}
                    grandTotal={previewingQuo.totalCost || 0}
                  />
                );
              })()}
            </div>


            <div style={{ padding: '16px 24px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', background: '#fff', borderRadius: '0 0 8px 8px' }}>
              <button className="btn btn-secondary" onClick={() => setPreviewingQuo(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Quotation Choice Modal */}
      {showEditChoice && (
        <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px', backdropFilter: 'blur(4px)' }}>
          <div className="modal-content" style={{ background: '#fff', borderRadius: '16px', width: '100%', maxWidth: '500px', padding: '32px', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', border: '1px solid #e2e8f0' }}>
            <div style={{ textAlign: 'center', marginBottom: '24px' }}>
              <div style={{ width: '64px', height: '64px', background: 'var(--color-bg)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                <Pencil size={32} color="var(--color-primary)" />
              </div>
              <h2 style={{ margin: 0, fontSize: '24px', fontWeight: 800, color: '#1e293b' }}>Edit Quotation</h2>
              <p style={{ marginTop: '8px', color: '#64748b', fontSize: '15px' }}>
                You are about to edit this quotation. Please choose how you want to proceed.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <button 
                className="btn btn-primary btn-full" 
                style={{ justifyContent: 'flex-start', padding: '16px', height: 'auto', textAlign: 'left', background: 'var(--color-primary)', border: 'none' }}
                onClick={() => confirmLoadAndOption(false)}
              >
                <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                  <div style={{ padding: '10px', background: 'rgba(255,255,255,0.1)', borderRadius: '8px' }}>
                    <Pencil size={20} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '16px' }}>Edit Current Quotation</div>
                    <div style={{ fontWeight: 400, fontSize: '13px', opacity: 0.9 }}>Update the existing record with your changes.</div>
                  </div>
                </div>
              </button>

              <button 
                className="btn btn-secondary btn-full" 
                style={{ justifyContent: 'flex-start', padding: '16px', height: 'auto', textAlign: 'left', background: '#f1f5f9', border: '1px solid #e2e8f0', color: '#1e293b' }}
                onClick={() => confirmLoadAndOption(true)}
              >
                <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                  <div style={{ padding: '10px', background: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <Plus size={20} color="var(--color-primary)" />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '16px' }}>Save as New Quotation</div>
                    <div style={{ fontWeight: 400, fontSize: '13px', color: '#64748b' }}>Create a new separate record with your changes.</div>
                  </div>
                </div>
              </button>

              <button 
                className="btn btn-secondary btn-full" 
                style={{ marginTop: '8px' }}
                onClick={() => {
                  setShowEditChoice(false);
                  setPendingQuoToLoad(null);
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Edit Quotation Modal (The "Pop") */}
      {isEditModalOpen && (
        <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', backdropFilter: 'blur(8px)' }}>
          <div className="modal-content" style={{ background: '#fff', borderRadius: '16px', width: '100%', maxWidth: '1200px', maxHeight: '95vh', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '24px 32px', borderBottom: '1px solid #e2e8f0', background: 'var(--color-bg)', borderRadius: '16px 16px 0 0' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '22px', display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--color-primary)' }}>
                  <Pencil size={24} /> {saveAsNewAfterEdit ? 'Duplicating Quotation' : 'Editing Quotation'} — {editModalOrder?.orderNo}
                </h2>
                <p style={{ margin: '4px 0 0 36px', fontSize: '14px', color: '#64748b' }}>
                  {saveAsNewAfterEdit 
                    ? 'Creating a new version of this calculation. The original will remain unchanged.' 
                    : 'Updating the existing quotation. Changes will be saved directly to the original record.'}
                </p>
              </div>
              <button 
                onClick={() => setIsEditModalOpen(false)} 
                style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '50%', width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#64748b', transition: 'all 0.2s' }}
              >
                <X size={24} />
              </button>
            </div>

            <div style={{ overflowY: 'auto', padding: '32px', flex: 1, background: '#f8fafc' }}>
              <RecipeEditor
                stages={editModalStages as any}
                onChange={(updatedStages) => setEditModalStages(updatedStages as any)}
                chemicals={chemicals}
                dyes={dyes}
                allProcessStages={allProcessStages}
                customerName={editModalOrder?.customer?.customerName || customers.find(c => c.customerId === editModalOrder?.customerId)?.customerName}
                colorName={editModalOrder?.mlrMaster?.colorMaster?.colorName}
                mlrCode={editModalOrder?.mlrMaster?.mlrCode}
                onSave={handleModalSave}
                onCancel={() => setIsEditModalOpen(false)}
                isSaving={savingQuotation}
                saveButtonText={saveAsNewAfterEdit ? "Save as New Quotation" : "Update Existing Quotation"}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
