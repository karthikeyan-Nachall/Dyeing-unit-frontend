import { useEffect, useState, useMemo } from 'react';
import Header from '../components/Header';
import { useToast } from '../components/Toast';
import SearchableItemSelect from '../components/SearchableItemSelect';
import type { SelectOption } from '../components/SearchableItemSelect';
import api, { labService, processStageService, chemicalService, dyeService, chemicalUsageService } from '../services/api';
import type { LabMaster, ChemicalMaster, DyeMaster, ProcessStageMaster } from '../types/types';
import { Plus, Trash2, Save, RotateCcw, ChevronDown, ChevronUp, Beaker } from 'lucide-react';

interface UsageItem {
  id: string;
  usageId?: number;
  type: 'chemical' | 'dye';
  itemId: number;
  itemName: string;
  percentage: number | '';
  quantity: number | '';
  remarks: string;
}

interface StageData {
  id: string;
  stageId?: number;
  stageName: string;
  items: UsageItem[];
  collapsed: boolean;
}

/** LoopBack + pg often serialize NUMERIC columns as JSON strings; normalize for inputs. */
function numericFieldFromApi(v: unknown): number | '' {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'number' && !Number.isNaN(v)) return v;
  const n = Number(v);
  return Number.isNaN(n) ? '' : n;
}

export default function ChemicalUsage() {
  const { addToast } = useToast();

  const [labs, setLabs] = useState<LabMaster[]>([]);
  const [chemicals, setChemicals] = useState<ChemicalMaster[]>([]);
  const [dyes, setDyes] = useState<DyeMaster[]>([]);
  const [allProcessStages, setAllProcessStages] = useState<ProcessStageMaster[]>([]);

  const [selectedLabId, setSelectedLabId] = useState<number | ''>('');
  const [stages, setStages] = useState<StageData[]>([]);
  const [initialUsageIds, setInitialUsageIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Build searchable options for chemicals and dyes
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

  // Fetch initial master data with brand relations
  useEffect(() => {
    const fetchMasters = async () => {
      try {
        const [labData, chemData, dyeData, allStagesData] = await Promise.all([
          labService.getAll({ order: ['labName ASC'] }),
          chemicalService.getAll({ order: ['chemicalName ASC'], include: [{ relation: 'brand' }] }),
          dyeService.getAll({ order: ['dyeName ASC'], include: [{ relation: 'brand' }] }),
          processStageService.getAll()
        ]);
        setLabs(labData.filter(l => l.isActive !== false));
        setChemicals(chemData.filter(c => c.isActive !== false));
        setDyes(dyeData.filter(d => d.isActive !== false));
        setAllProcessStages(allStagesData.filter(s => s.isActive !== false));
      } catch (err: any) {
        addToast('error', err.message || 'Failed to load master data');
      }
    };
    fetchMasters();
  }, [addToast]);

  // Load process stages when lab is selected
  useEffect(() => {
    if (!selectedLabId) {
      setStages([]);
      return;
    }

    const fetchProcessStages = async () => {
      setLoading(true);
      try {
        const existingUsages = await chemicalUsageService.getAll({
          where: { labMasterId: selectedLabId }
        });

        if (existingUsages.length === 0) {
          setStages([]);
          setInitialUsageIds([]);
          return;
        }

        const activeStageIds = Array.from(new Set(existingUsages.map(u => u.stageId)));

        const stageData = await processStageService.getAll({
          where: { stageId: { inq: activeStageIds } }
        });

        setInitialUsageIds(existingUsages.map(u => u.usageId!));

        const initialStagesData = stageData.map((stage, sIdx) => {
          const stageUsages = existingUsages.filter(u => u.stageId === stage.stageId);

          return {
            id: `stage_${stage.stageId}_${Date.now()}`,
            stageId: stage.stageId,
            stageName: stage.stageName,
            items: stageUsages.map((u, iIdx) => {
              const isDye = !!u.dyeId;
              const itemId = isDye ? u.dyeId! : (u.chemicalId || 0);
              let itemName = '';
              if (isDye) {
                const d = dyes.find(dy => dy.dyeId === itemId);
                itemName = d?.dyeName || '';
              } else {
                const c = chemicals.find(ch => ch.chemicalId === itemId);
                itemName = c?.chemicalName || '';
              }
              return {
                id: `item_${sIdx}_${iIdx}_${Date.now()}`,
                usageId: u.usageId,
                type: (isDye ? 'dye' : 'chemical') as 'chemical' | 'dye',
                itemId,
                itemName,
                percentage: numericFieldFromApi(u.percentage),
                quantity: numericFieldFromApi(u.quantity),
                remarks: u.remarks || '',
              };
            }),
            collapsed: false
          };
        });

        setStages(initialStagesData);
      } catch (err: any) {
        addToast('error', err.message || 'Failed to load process stages');
      } finally {
        setLoading(false);
      }
    };

    fetchProcessStages();
  }, [selectedLabId, addToast, chemicals, dyes]);

  /* ═══ Smart Stage Selection ═══ */
  const selectedStageIds = useMemo(() => {
    return stages.map(s => s.stageId).filter(Boolean) as number[];
  }, [stages]);

  /* ═══ Stage Operations ═══ */
  const handleAddStage = () => {
    setStages(prev => [...prev, {
      id: `new_stage_${Date.now()}`,
      stageName: 'New Stage',
      items: [],
      collapsed: false
    }]);
  };

  const handleRemoveStage = (id: string) => {
    if (!confirm('Remove this entire stage? (Will delete rules when saved)')) return;
    setStages(prev => prev.filter(s => s.id !== id));
  };

  const toggleStageCollapse = (id: string) => {
    setStages(prev => prev.map(s => s.id === id ? { ...s, collapsed: !s.collapsed } : s));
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

  /* ═══ Row Operations ═══ */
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
            remarks: '',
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

            if (field === 'type') {
              updated.itemId = 0;
              updated.itemName = '';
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

  const handleSearchableItemChange = (stageId: string, itemId: string, selectedId: number, selectedName: string) => {
    setStages(prev => prev.map(s => {
      if (s.id === stageId) {
        const newItems = s.items.map(i => {
          if (i.id === itemId) {
            return { ...i, itemId: selectedId, itemName: selectedName };
          }
          return i;
        });
        return { ...s, items: newItems };
      }
      return s;
    }));
  };

  /* ═══ Keyboard Navigation (Excel-style) ═══ */
  const handleKeyDown = (e: React.KeyboardEvent, stageId: string, itemIdx: number, fieldName: string) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const nextId = `${stageId}-${itemIdx + 1}-${fieldName}`;
      const nextEl = document.getElementById(nextId);

      if (nextEl) {
        nextEl.focus();
      } else {
        handleAddRow(stageId);
        setTimeout(() => {
          document.getElementById(nextId)?.focus();
        }, 50);
      }
    }
  };

  /* ═══ Save ═══ */
  const handleSave = async () => {
    if (!selectedLabId) {
      addToast('error', 'Please select a lab');
      return;
    }

    // Validation
    for (const stage of stages) {
      for (let i = 0; i < stage.items.length; i++) {
        const item = stage.items[i];
        if (!item.itemId) {
          addToast('error', `Please select an item in ${stage.stageName} (Row ${i + 1})`);
          return;
        }
        if (item.percentage === '' && item.quantity === '') {
          addToast('error', `Please enter either percentage or quantity in ${stage.stageName} (Row ${i + 1})`);
          return;
        }
      }
    }

    setSaving(true);
    try {
      const promises: Promise<any>[] = [];
      const currentUsageIds = new Set<number>();

      for (let i = 0; i < stages.length; i++) {
        const stage = stages[i];
        const actualStageId = stage.stageId;

        if (!actualStageId) {
          addToast('error', `Stage "${stage.stageName}" has no valid Process Stage selected. Please select an existing stage.`);
          setSaving(false);
          return;
        }

        for (const item of stage.items) {
          const chemicalUsagePayload: any = {
            stageId: actualStageId,
            labMasterId: selectedLabId,
            percentage: item.percentage === '' ? 0 : Number(item.percentage),
            quantity: item.quantity === '' ? 0 : Number(item.quantity),
          };
          const remarkTrim = typeof item.remarks === 'string' ? item.remarks.trim() : '';
          if (remarkTrim) {
            chemicalUsagePayload.remarks = remarkTrim;
          } else if (item.usageId) {
            chemicalUsagePayload.remarks = null;
          }

          if (item.type === 'chemical') {
            chemicalUsagePayload.chemicalId = item.itemId;
          } else if (item.type === 'dye') {
            chemicalUsagePayload.dyeId = item.itemId;
          }

          if (item.usageId) {
            currentUsageIds.add(item.usageId);
            promises.push(api.patch(`/chemical-usages/${item.usageId}`, chemicalUsagePayload));
          } else {
            promises.push(api.post('/chemical-usages', chemicalUsagePayload));
          }
        }
      }

      for (const id of initialUsageIds) {
        if (!currentUsageIds.has(id)) {
          promises.push(api.delete(`/chemical-usages/${id}`));
        }
      }

      if (promises.length === 0) {
        addToast('info', 'No items to save');
        setSaving(false);
        return;
      }

      await Promise.all(promises);
      addToast('success', 'Chemical/Dye usage saved successfully');

      // Refresh
      const freshUsages = await chemicalUsageService.getAll({
        where: { labMasterId: selectedLabId }
      });

      if (freshUsages.length === 0) {
        setStages([]);
        setInitialUsageIds([]);
      } else {
        const activeStageIds = Array.from(new Set(freshUsages.map(u => u.stageId)));
        const activeStageData = await processStageService.getAll({
          where: { stageId: { inq: activeStageIds } }
        });

        setInitialUsageIds(freshUsages.map(u => u.usageId!));

        const refreshedStages = activeStageData.map((stage, sIdx) => {
          const stageUsages = freshUsages.filter(u => u.stageId === stage.stageId);
          return {
            id: `stage_${stage.stageId}_${Date.now()}`,
            stageId: stage.stageId,
            stageName: stage.stageName,
            items: stageUsages.map((u, iIdx) => {
              const isDye = !!u.dyeId;
              const itemId = isDye ? u.dyeId! : (u.chemicalId || 0);
              let itemName = '';
              if (isDye) {
                const d = dyes.find(dy => dy.dyeId === itemId);
                itemName = d?.dyeName || '';
              } else {
                const c = chemicals.find(ch => ch.chemicalId === itemId);
                itemName = c?.chemicalName || '';
              }
              return {
                id: `item_${sIdx}_${iIdx}_${Date.now()}`,
                usageId: u.usageId,
                type: (isDye ? 'dye' : 'chemical') as 'chemical' | 'dye',
                itemId,
                itemName,
                percentage: numericFieldFromApi(u.percentage),
                quantity: numericFieldFromApi(u.quantity),
                remarks: u.remarks || '',
              };
            }),
            collapsed: false
          };
        });

        setStages(refreshedStages);
      }
    } catch (err: any) {
      const details = err.response?.data?.error?.details || err.response?.data?.details;
      const detailStr = details ? JSON.stringify(details) : '';
      addToast('error', `${err.response?.data?.error?.message || err.message} ${detailStr}`);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (!confirm('Are you sure you want to clear all data?')) return;
    setStages(prev => prev.map(s => ({ ...s, items: [] })));
  };

  return (
    <>
      <Header
        title="Ganapathy Process"
        breadcrumbs={[{ label: 'Usage' }, { label: 'Process Usage', active: true }]}
        showSearch={false}
      />
      <div className="page-content">
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '8px' }}>
          <h1 className="page-title" style={{ fontSize: '26px' }}>Chemical & Dye Usage</h1>
        </div>

        <div className="page-grid-wide" style={{ gridTemplateColumns: '1fr 300px' }}>
          {/* ═══ LEFT: Parameters + Stages ═══ */}
          <div>
            {/* Lab Selection Card */}
            <div className="rc-params-card">
              <div className="rc-params-header">
                <div className="rc-params-title">
                  <Beaker size={22} color="var(--color-primary)" />
                  Usage Configuration
                </div>
                <span style={{ fontSize: '12px', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 600 }}>Recipe Setup</span>
              </div>

              <div className="rc-params-grid">
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Select Lab</label>
                  <select
                    className="form-select"
                    value={selectedLabId}
                    onChange={e => setSelectedLabId(e.target.value ? Number(e.target.value) : '')}
                  >
                    <option value="" className='form-option'>Choose a Lab</option>
                    {labs.map(lab => (
                      <option key={lab.labMasterId} value={lab.labMasterId}>
                        {lab.labName} {lab.labCode ? `(${lab.labCode})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Loading */}
            {loading && (
              <div className="card" style={{ textAlign: 'center', padding: '40px' }}>
                <div className="spinner spinner-sm" style={{ margin: '0 auto 16px' }} />
                <p style={{ color: 'var(--color-text-muted)' }}>Loading stages...</p>
              </div>
            )}

            {/* Stages */}
            {!loading && selectedLabId && (
              <div className="stages-container">
                {stages.length === 0 ? (
                  <div className="empty-state">
                    <p>No process stages found for the selected lab.</p>
                    <button className="btn btn-primary" style={{ marginTop: '16px' }} onClick={handleAddStage}>
                      <Plus size={16} /> Add Process Stage
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                    {stages.map((stage, idx) => (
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
                                .filter(ps => !selectedStageIds.includes(ps.stageId!) || ps.stageId === stage.stageId)
                                .map(ps => (
                                  <option key={ps.stageId} value={ps.stageId}>{ps.stageName}</option>
                                ))
                              }
                            </select>

                            <div className="rc-stage-badges">
                              {stage.items.filter(i => i.type === 'chemical').length > 0 && (
                                <span className="rc-stage-badge">Chemicals: {stage.items.filter(i => i.type === 'chemical').length}</span>
                              )}
                              {stage.items.filter(i => i.type === 'dye').length > 0 && (
                                <span className="rc-stage-badge">Dyes: {stage.items.filter(i => i.type === 'dye').length}</span>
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
                                    <th style={{ width: '160px' }}>Remarks <span style={{ fontWeight: 400, color: 'var(--color-text-muted)', fontSize: '11px' }}>(optional)</span></th>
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
                                          onChange={(id, name) => handleSearchableItemChange(stage.id, item.id, id, name)}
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
                                          type="text"
                                          className="spreadsheet-input"
                                          id={`${stage.id}-${itemIdx}-remarks`}
                                          placeholder="Optional"
                                          value={item.remarks}
                                          onChange={(e) => handleItemChange(stage.id, item.id, 'remarks', e.target.value)}
                                          onKeyDown={e => handleKeyDown(e, stage.id, itemIdx, 'remarks')}
                                        />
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

            {/* Empty initial state */}
            {!loading && !selectedLabId && (
              <div className="card" style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--color-text-muted)' }}>
                <Beaker size={48} style={{ margin: '0 auto 16px', opacity: 0.3 }} />
                <p style={{ fontSize: '16px', fontWeight: 600, marginBottom: '8px', color: 'var(--color-text-secondary)' }}>
                  Ready to Configure
                </p>
                <p style={{ fontSize: '13px' }}>
                  Select a lab to configure its chemical and dye usage recipe. You can add, edit, and remove items per process stage.
                </p>
              </div>
            )}
          </div>

          {/* ═══ RIGHT: Summary Sidebar ═══ */}
          <div className='rc-cost-summary-main' style={{ display: 'flex', flexDirection: 'column', gap: '16px', position: 'sticky', top: '80px' }}>
            {/* Summary */}
            <div className="rc-cost-summary">
              <div className="rc-cost-header">
                <h3>Usage Summary</h3>
              </div>
              <div className="rc-cost-body">
                {selectedLabId && stages.length > 0 ? (
                  <>
                    <div className="rc-cost-row">
                      <span className="rc-cost-label">Total Stages</span>
                      <span className="rc-cost-value">{stages.length}</span>
                    </div>
                    <div className="rc-cost-row">
                      <span className="rc-cost-label">Total Chemicals</span>
                      <span className="rc-cost-value">{stages.reduce((sum, s) => sum + s.items.filter(i => i.type === 'chemical').length, 0)}</span>
                    </div>
                    <div className="rc-cost-row">
                      <span className="rc-cost-label">Total Dyes</span>
                      <span className="rc-cost-value">{stages.reduce((sum, s) => sum + s.items.filter(i => i.type === 'dye').length, 0)}</span>
                    </div>
                    <hr className="rc-cost-divider" />
                    <div className="rc-grand-total-label">Total Items</div>
                    <div className="rc-grand-total-value">
                      {stages.reduce((sum, s) => sum + s.items.length, 0)}
                      <span className="rc-grand-total-currency">items</span>
                    </div>
                  </>
                ) : (
                  <div style={{ textAlign: 'center', padding: '20px 0', color: 'var(--color-text-muted)', fontSize: '13px' }}>
                    <p>No lab selected</p>
                  </div>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="rc-sidebar-actions">
              <button className="btn btn-primary btn-full" onClick={handleSave} disabled={saving || !selectedLabId}>
                <Save size={16} /> {saving ? 'Saving...' : 'Save Usage'}
              </button>
              <button className="btn btn-secondary btn-full" onClick={handleReset} disabled={saving || !selectedLabId}>
                <RotateCcw size={16} /> Reset All
              </button>
            </div>

          </div>
        </div>
      </div>
    </>
  );
}
