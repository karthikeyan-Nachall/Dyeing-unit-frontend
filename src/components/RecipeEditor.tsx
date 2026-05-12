import { useState, useMemo, useEffect } from 'react';
import { 
  Plus, 
  Trash2, 
  ChevronDown, 
  ChevronUp, 
  Save, 
  X,
  PlusCircle
} from 'lucide-react';
import { formatCurrency, formatNumber } from '../utils/utils';
import SearchableItemSelect from './SearchableItemSelect';
import type { SelectOption } from './SearchableItemSelect';
import type { 
  ChemicalMaster, 
  DyeMaster, 
  ProcessStageMaster 
} from '../types/types';

export interface UsageItem {
  id: string;
  type: 'chemical' | 'dye';
  itemId: number;
  itemName: string;
  percentage: number | '';
  quantity: number | '';
  rate: number | '';
}

export interface StageData {
  id: string;
  stageId?: number;
  stageName: string;
  items: UsageItem[];
  collapsed: boolean;
}

interface RecipeEditorProps {
  stages: StageData[];
  onChange: (stages: StageData[]) => void;
  chemicals: ChemicalMaster[];
  dyes: DyeMaster[];
  allProcessStages: ProcessStageMaster[];
  customerName?: string;
  colorName?: string;
  mlrCode?: string;
  onSave: (updatedStages: StageData[], totals: any) => void;
  onCancel: () => void;
  isSaving?: boolean;
  saveButtonText?: string;
  showSummarySideBar?: boolean;
  /** When true, recipe grid is display-only (no add/remove/edit rows or stages). */
  readOnly?: boolean;
  /** Hide cancel when embedded in a locked quotation workflow. */
  hideCancel?: boolean;
  footer?: React.ReactNode;
  extraActions?: React.ReactNode;
}

export default function RecipeEditor({
  stages,
  onChange,
  chemicals,
  dyes,
  allProcessStages,
  customerName,
  colorName,
  mlrCode,
  onSave,
  onCancel,
  isSaving = false,
  saveButtonText = "Save Changes",
  showSummarySideBar = true,
  readOnly = false,
  hideCancel = false,
  footer,
  extraActions
}: RecipeEditorProps) {

  /* ═══ Handlers ═══ */

  const handleAddStage = () => {
    if (readOnly) return;
    onChange([...stages, {
      id: `stage_${Date.now()}`,
      stageName: 'New Stage',
      items: [],
      collapsed: false
    }]);
  };

  const handleRemoveStage = (id: string) => {
    if (readOnly) return;
    onChange(stages.filter(s => s.id !== id));
  };

  const toggleStageCollapse = (id: string) => {
    onChange(stages.map(s => s.id === id ? { ...s, collapsed: !s.collapsed } : s));
  };

  const handleAddRow = (stageId: string) => {
    if (readOnly) return;
    onChange(stages.map(s => {
      if (s.id === stageId) {
        return {
          ...s,
          items: [...s.items, {
            id: `item_${Date.now()}`,
            type: 'chemical',
            itemId: 0,
            itemName: '',
            percentage: 0,
            quantity: 0,
            rate: 0
          }]
        };
      }
      return s;
    }));
  };

  const handleRemoveRow = (stageId: string, itemId: string) => {
    if (readOnly) return;
    onChange(stages.map(s => {
      if (s.id === stageId) {
        return { ...s, items: s.items.filter(i => i.id !== itemId) };
      }
      return s;
    }));
  };

  const handleItemChange = (stageId: string, itemId: string, field: keyof UsageItem, value: any) => {
    if (readOnly) return;
    onChange(stages.map(s => {
      if (s.id === stageId) {
        const newItems = s.items.map(i => {
          if (i.id === itemId) {
            const updated = { ...i, [field]: value };
            if (field === 'itemId') {
              const id = Number(value);
              if (updated.type === 'chemical') {
                const chem = chemicals.find(
                  (c) => Number(c.chemicalId) === id,
                );
                if (chem) {
                  const br = chem.baseRate as number | string | null | undefined;
                  updated.rate =
                    br != null && String(br).trim() !== ''
                      ? Number(br)
                      : '';
                  updated.itemName = chem.chemicalName;
                }
              } else {
                const dye = dyes.find((d) => Number(d.dyeId) === id);
                if (dye) {
                  const br = dye.baseRate as number | string | null | undefined;
                  updated.rate =
                    br != null && String(br).trim() !== ''
                      ? Number(br)
                      : '';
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
    if (readOnly) return;
    const selectedStage = allProcessStages.find(s => s.stageId === Number(value));
    onChange(stages.map(s => {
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

  /* ═══ Calculations ═══ */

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
        stageTotal: stageChemCost + stageDyeCost,
        stageChemicalCost: stageChemCost,
        stageDyeCost: stageDyeCost
      };
    });
  }, [stages]);

  const totalChemicalCost = computedStages.reduce((sum, s) => sum + (s.stageChemicalCost || 0), 0);
  const totalDyeCost = computedStages.reduce((sum, s) => sum + (s.stageDyeCost || 0), 0);
  const grandTotal = totalChemicalCost + totalDyeCost;

  /* ═══ Dropdown Options ═══ */

  const chemicalOptions: SelectOption[] = useMemo(() =>
    chemicals.map(c => ({
      id: c.chemicalId || 0,
      name: c.chemicalName,
      brandName: c.brand?.brandName,
      code: c.chemicalCode,
    })), [chemicals]);

  const dyeOptions: SelectOption[] = useMemo(() =>
    dyes.map(d => ({
      id: d.dyeId || 0,
      name: d.dyeName,
      brandName: d.brand?.brandName,
      code: d.dyeCode,
    })), [dyes]);

  return (
    <div className="recipe-editor-container">
      {/* ═══ LEFT: Spreadsheet Area ═══ */}
      <div className="recipe-main-content">

        <div className="stages-stack" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {stages.map((stage, sIdx) => (
            <div key={stage.id} className={`stage-card ${stage.collapsed ? 'is-collapsed' : ''}`} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
              <div 
                className="stage-header" 
                onClick={() => toggleStageCollapse(stage.id)}
                style={{ background: '#f8fafc', padding: '12px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', borderBottom: stage.collapsed ? 'none' : '1px solid #e2e8f0' }}
              >
                <div className="stage-title-area" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div className="drag-handle" style={{ color: '#94a3b8' }}>
                    {stage.collapsed ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
                  </div>
                  
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    {readOnly ? (
                      <div
                        style={{
                          background: '#f1f5f9',
                          border: '1px solid #e2e8f0',
                          borderRadius: '8px',
                          padding: '8px 16px',
                          fontSize: '15px',
                          fontWeight: 700,
                          color: '#1e293b',
                          minWidth: '220px',
                        }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {stage.stageName || '—'}
                      </div>
                    ) : (
                      <>
                    <select 
                      className="stage-name-select"
                      value={stage.stageId || ''}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => handleStageNameChange(stage.id, e.target.value)}
                      style={{ 
                        appearance: 'none',
                        background: '#f1f5f9', 
                        border: '1px solid #e2e8f0',
                        borderRadius: '8px',
                        padding: '8px 36px 8px 16px',
                        fontSize: '15px', 
                        fontWeight: 700, 
                        color: '#1e293b', 
                        cursor: 'pointer', 
                        outline: 'none',
                        minWidth: '220px'
                      }}
                    >
                      <option value="">Select Stage...</option>
                      {allProcessStages
                        .filter(ps => !stages.some(s => s.stageId === ps.stageId) || ps.stageId === stage.stageId)
                        .map(ps => (
                          <option key={ps.stageId} value={ps.stageId}>{ps.stageName}</option>
                        ))
                      }
                    </select>
                    <ChevronDown size={16} style={{ position: 'absolute', right: '12px', pointerEvents: 'none', color: '#64748b' }} />
                      </>
                    )}
                  </div>

                  <div className="recipe-badge-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ background: '#fff', border: '1px solid #e2e8f0', padding: '6px 12px', borderRadius: '8px', fontSize: '13px', color: '#64748b', fontWeight: 500 }}>
                      Chemicals: <strong style={{ color: '#1e293b' }}>{formatCurrency(computedStages[sIdx]?.stageTotal || 0)}</strong>
                    </div>
                    <div style={{ background: '#f1f5f9', padding: '6px 12px', borderRadius: '20px', fontSize: '13px', color: '#475569', fontWeight: 600 }}>
                      {stage.items.length} Items
                    </div>
                  </div>
                </div>

                {!readOnly && (
                <div className="stage-controls" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                   <button 
                    className="icon-btn danger" 
                    onClick={(e) => { e.stopPropagation(); handleRemoveStage(stage.id); }}
                    title="Remove Stage"
                    style={{ background: '#fff', border: '1px solid #fee2e2', color: '#ef4444', cursor: 'pointer', padding: '8px', borderRadius: '8px' }}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
                )}
              </div>

              {!stage.collapsed && (
                <div className="stage-body" style={{ padding: '0' }}>
                  <table className="excel-spreadsheet">
                    <thead>
                      <tr>
                        <th style={{ width: '35px', textAlign: 'center', background: '#f1f5f9' }}>#</th>
                        <th style={{ width: '100px' }}>Type</th>
                        <th>Item Description</th>
                        <th style={{ width: '80px', textAlign: 'center' }}>%</th>
                        <th style={{ width: '110px', textAlign: 'center' }}>Qty (KG)</th>
                        <th style={{ width: '110px', textAlign: 'center' }}>Rate (₹)</th>
                        <th style={{ width: '120px', textAlign: 'right' }}>Amount (₹)</th>
                        {!readOnly && <th style={{ width: '40px' }}></th>}
                      </tr>
                    </thead>
                    <tbody>
                      {stage.items.map((item, iIdx) => (
                        <tr key={item.id}>
                          <td style={{ 
                            background: '#f8fafc', 
                            textAlign: 'center', 
                            fontSize: '11px', 
                            fontWeight: 700, 
                            color: '#94a3b8',
                            borderRight: '1px solid #e2e8f0'
                          }}>
                            {iIdx + 1}
                          </td>
                          <td style={{ padding: '0' }}>
                            <select 
                              className="excel-cell-input"
                              value={item.type}
                              onChange={(e) => handleItemChange(stage.id, item.id, 'type', e.target.value)}
                              disabled={readOnly}
                              style={{ width: '100%', padding: '0 8px', height: '100%', border: 'none', background: readOnly ? '#f8fafc' : 'transparent', outline: 'none' }}
                            >
                              <option value="chemical">Chemical</option>
                              <option value="dye">Dye</option>
                            </select>
                          </td>
                          <td className="excel-cell-searchable" style={{ padding: '0' }}>
                            <SearchableItemSelect
                              options={item.type === 'chemical' ? chemicalOptions : dyeOptions}
                              value={item.itemId}
                              onChange={(id) => {
                                handleItemChange(stage.id, item.id, 'itemId', id);
                              }}
                              placeholder={`Search ${item.type}...`}
                              transparent={true}
                              disabled={readOnly}
                            />
                          </td>
                          <td style={{ padding: '0' }}>
                            <input 
                              id={`${stage.id}-${iIdx}-percentage`}
                              type="number" 
                              className="excel-cell-input text-center"
                              value={item.percentage}
                              readOnly={readOnly}
                              onChange={(e) => handleItemChange(stage.id, item.id, 'percentage', e.target.value)}
                              onKeyDown={(e) => handleKeyDown(e, stage.id, iIdx, 'percentage')}
                              style={{ width: '100%', padding: '10px', textAlign: 'center', border: 'none', background: readOnly ? '#f8fafc' : 'transparent' }}
                            />
                          </td>
                          <td style={{ padding: '0' }}>
                            <input 
                               id={`${stage.id}-${iIdx}-quantity`}
                              type="number" 
                              className="excel-cell-input text-center"
                              value={item.quantity}
                              readOnly={readOnly}
                              onChange={(e) => handleItemChange(stage.id, item.id, 'quantity', e.target.value)}
                               onKeyDown={(e) => handleKeyDown(e, stage.id, iIdx, 'quantity')}
                               style={{ width: '100%', padding: '10px', textAlign: 'center', border: 'none', background: readOnly ? '#f8fafc' : 'transparent' }}
                            />
                          </td>
                          <td style={{ padding: '0' }}>
                            <input 
                               id={`${stage.id}-${iIdx}-rate`}
                              type="number" 
                              className="excel-cell-input text-center"
                              value={item.rate}
                              readOnly={readOnly}
                              onChange={(e) => handleItemChange(stage.id, item.id, 'rate', e.target.value)}
                               onKeyDown={(e) => handleKeyDown(e, stage.id, iIdx, 'rate')}
                               style={{ width: '100%', padding: '10px', textAlign: 'center', border: 'none', background: readOnly ? '#f8fafc' : 'transparent' }}
                            />
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: '#1e293b', padding: '0 12px' }}>
                            {formatNumber(Number(item.quantity || 0) * Number(item.rate || 0))}
                          </td>
                          {!readOnly && (
                          <td style={{ textAlign: 'center' }}>
                            <button 
                              className="icon-btn danger" 
                              onClick={() => handleRemoveRow(stage.id, item.id)}
                              style={{ border: 'none', background: 'transparent', color: '#94a3b8', cursor: 'pointer' }}
                            >
                              <X size={14} />
                            </button>
                          </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="stage-footer" style={{ borderTop: '1px solid #e2e8f0', padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fff' }}>
                    {!readOnly && (
                    <button 
                      className="btn btn-outline" 
                      onClick={() => handleAddRow(stage.id)}
                      style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '8px', 
                        color: '#64748b', 
                        fontSize: '14px', 
                        fontWeight: 600, 
                        padding: '10px 16px',
                        border: '1px solid #e2e8f0',
                        borderRadius: '10px',
                        background: '#fff'
                      }}
                    >
                      <Plus size={18} /> Add Chemical/Dye
                    </button>
                    )}
                    {readOnly && <div />}

                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Stage Total</span>
                      <span style={{ fontSize: '20px', fontWeight: 800, color: '#1e293b' }}>
                        {formatCurrency(computedStages[sIdx]?.stageTotal || 0)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}

          {stages.length === 0 && (
            <div className="empty-stages" style={{ textAlign: 'center', padding: '60px', background: '#fff', borderRadius: '12px', border: '2px dashed #e2e8f0' }}>
              <Calculator size={48} color="#cbd5e1" />
              <p style={{ marginTop: '16px', color: '#64748b' }}>
                {readOnly
                  ? 'No process recipe in the saved MLR for this line.'
                  : 'No stages added yet. Start by adding a process stage.'}
              </p>
              {!readOnly && (
                <button className="btn btn-primary" style={{ marginTop: '16px' }} onClick={handleAddStage}>Add Your First Stage</button>
              )}
            </div>
          )}
          {stages.length > 0 && !readOnly && (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '16px', marginTop: '12px', paddingBottom: '24px' }}>
              <button className="btn btn-secondary" onClick={handleAddStage} style={{ borderRadius: '24px', padding: '10px 24px', display: 'flex', alignItems: 'center', gap: '8px', border: '1px dashed var(--color-primary)', background: '#f0f9ff', color: 'var(--color-primary)' }}>
                <PlusCircle size={20} /> Add Next Process Stage
              </button>
              {extraActions}
            </div>
          )}
          {stages.length > 0 && readOnly && extraActions && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '12px', paddingBottom: '24px' }}>
              {extraActions}
            </div>
          )}
        </div>
      </div>

      {/* ═══ RIGHT: Cost Summary Sidebar ═══ */}
      {showSummarySideBar && (
        <div className="recipe-sidebar-column" style={{ position: 'sticky', top: '0px' }}>
          <div className="recipe-summary-card" style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)', position: 'sticky', top: '24px' }}>
            <div style={{ background: 'var(--app-primary-surface-gradient)', color: '#fff', padding: '20px', textAlign: 'center', borderBottom: '1px solid rgba(56, 189, 248, 0.2)' }}>
              <div style={{ textTransform: 'uppercase', fontSize: '11px', fontWeight: 700, letterSpacing: '1px', opacity: 0.8, marginBottom: '4px' }}>Total Recipe Cost</div>
              <div style={{ fontSize: '28px', fontWeight: 800 }}>{formatCurrency(grandTotal)}</div>
            </div>
            
            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '12px', borderBottom: '1px solid #f1f5f9' }}>
                 <span style={{ color: '#64748b', fontSize: '13px', fontWeight: 500 }}>Chemical Cost</span>
                 <span style={{ fontWeight: 700, color: '#1e293b' }}>{formatCurrency(totalChemicalCost)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '12px', borderBottom: '1px solid #f1f5f9' }}>
                 <span style={{ color: '#64748b', fontSize: '13px', fontWeight: 500 }}>Dye Cost</span>
                 <span style={{ fontWeight: 700, color: '#1e293b' }}>{formatCurrency(totalDyeCost)}</span>
              </div>
              
              <div style={{ marginTop: '8px' }}>
                <button 
                  className="btn btn-primary btn-full" 
                  onClick={() => onSave(stages, { totalChemicalCost, totalDyeCost, grandTotal })}
                  disabled={isSaving || stages.length === 0 || readOnly}
                  style={{ height: '48px', fontSize: '15px' }}
                >
                  {isSaving ? 'Processing...' : <><Save size={18} /> {saveButtonText}</>}
                </button>
                
                {!hideCancel && (
                <button 
                  className="btn btn-secondary btn-full" 
                  onClick={onCancel}
                  disabled={isSaving}
                  style={{ marginTop: '10px' }}
                >
                  Cancel
                </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {footer && <div className="recipe-editor-footer">{footer}</div>}

      <style>{`
        .recipe-editor-container {
          display: grid;
          grid-template-columns: ${showSummarySideBar ? '1fr 340px' : '1fr'};
          gap: 24px;
          align-items: start;
        }

        .excel-spreadsheet {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
        }

        .excel-spreadsheet th {
          background: linear-gradient(180deg, var(--table-col-header-bg-start) 0%, var(--table-col-header-bg-end) 100%);
          color: var(--table-col-header-fg);
          font-size: 11px;
          font-weight: 800;
          text-transform: uppercase;
          text-align: left;
          padding: 12px 16px;
          border-bottom: 2px solid var(--table-col-header-border);
        }

        .excel-spreadsheet tr:nth-child(even) {
          background: #fcfdfe;
        }

        .excel-spreadsheet td {
          border: 1px solid #e2e8f0;
          height: 38px;
          position: relative;
          transition: all 0.1s ease;
        }

        .excel-spreadsheet td:focus-within {
          outline: 2px solid #0078d4;
          outline-offset: -2px;
          background: #fff !important;
          z-index: 10;
        }

        .excel-cell-input {
          font-size: 13px;
          color: #1e293b;
          font-weight: 500;
        }

        .excel-cell-input:focus {
          background: transparent !important;
          outline: none;
        }

        .icon-btn:hover {
          background: #fee2e2 !important;
          border-radius: 4px;
        }

        @media (max-width: 1024px) {
          .recipe-editor-container {
            grid-template-columns: 1fr;
          }
          .recipe-sidebar-column {
            order: -1;
          }
          .recipe-summary-card {
            position: static !important;
          }
        }
      `}</style>
    </div>
  );
}

const Calculator = ({ size }: { size: number, color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="16" height="20" x="4" y="2" rx="2" /><line x1="8" x2="16" y1="6" y2="6" /><line x1="16" x2="16" y1="14" y2="18" /><path d="M16 10h.01" /><path d="M12 10h.01" /><path d="M8 10h.01" /><path d="M12 14h.01" /><path d="M8 14h.01" /><path d="M12 18h.01" /><path d="M8 18h.01" /></svg>
);
