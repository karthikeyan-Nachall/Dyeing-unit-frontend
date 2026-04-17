import { useState, useEffect } from "react"
import { Plus, Trash2, Loader2, MessageSquare, Send, Calendar, PieChart, Edit } from "lucide-react"
import {
  fetchAllConfig,
  createConfigOption,
  updateConfigOption,
  deleteConfigOption,
  sendWhatsAppReport,
  sendChartReport,
  type ConfigOption,
} from "@/services/config"
import Modal from "@/components/Modal"
import LoadingSpinner from "@/components/LoadingSpinner"
import Header from "@/components/Header"

export function Config() {
  const [config, setConfig] = useState<Record<string, ConfigOption[]>>({})
  const [loading, setLoading] = useState(true)
  const [sendingReport, setSendingReport] = useState(false)
  const [reportDate, setReportDate] = useState(new Date().toISOString().split('T')[0])
  const [sendResult, setSendResult] = useState<{
    success: boolean;
    message: string;
    successCount?: number;
    failureCount?: number;
    totalNumbers?: number;
  } | null>(null)
  const [newValues, setNewValues] = useState({
    machine: "",
    customer: "",
    whatsapp_phone: "",
  })
  const [editingOption, setEditingOption] = useState<ConfigOption | null>(null)
  const [editValue, setEditValue] = useState("")
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)

  const [sendingChartReport, setSendingChartReport] = useState(false)
  const [chartYear, setChartYear] = useState(new Date().getFullYear().toString())
  const [chartMonth, setChartMonth] = useState((new Date().getMonth() + 1).toString())
  const [selectedCharts, setSelectedCharts] = useState<string[]>([])
  const [chartSendResult, setChartSendResult] = useState<{
    success: boolean;
    message: string;
    successCount?: number;
    failureCount?: number;
    totalNumbers?: number;
  } | null>(null)

  useEffect(() => { loadConfig() }, [])

  const loadConfig = async () => {
  try {
    setLoading(true);

    const data = await fetchAllConfig();

    if (!Array.isArray(data)) {
      console.error('Invalid data format:', data);
      return;
    }

    const grouped: Record<string, ConfigOption[]> = {};

    data.forEach(item => {
      const key = item.configType;

      if (!grouped[key]) {
        grouped[key] = [];
      }

      grouped[key].push(item);
    });

    setConfig(grouped);
  } catch (err) {
    console.error(err);
  } finally {
    setLoading(false);
  }
};
  const handleAdd = async (type: 'machine' | 'customer' | 'whatsapp_phone') => {
    const value = newValues[type].trim()
    if (!value) return
    try {
      await createConfigOption(type, value)
      setNewValues({ ...newValues, [type]: "" })
      await loadConfig()
    } catch (err: any) { alert(err.message || 'Failed to add option') }
  }

  const handleDelete = async (id: any) => {
    if (!confirm('Are you sure you want to delete this option?')) return
    try {
      await deleteConfigOption(id)
      await loadConfig()
    } catch { alert('Failed to delete option') }
  }

  const handleEdit = (option: ConfigOption) => {
    setEditingOption(option)
    setEditValue(option.optionValue)
    setIsEditDialogOpen(true)
  }

  const handleSaveEdit = async () => {
    if (!editingOption || !editValue.trim()) return
    try {
      await updateConfigOption(editingOption.id, {
  optionValue: editValue.trim(),
});
      setIsEditDialogOpen(false)
      setEditingOption(null)
      setEditValue("")
      await loadConfig()
    } catch (err: any) { alert(err.message || 'Failed to update option') }
  }

  const handleCancelEdit = () => {
    setIsEditDialogOpen(false)
    setEditingOption(null)
    setEditValue("")
  }

  const handleSendWhatsAppReport = async () => {
    if (!config.whatsapp_phone?.length) return alert('Add at least one WhatsApp number.')
    if (!confirm(`Send daily report for ${reportDate}?`)) return
    try {
      setSendingReport(true)
      setSendResult(null)
      const res = await sendWhatsAppReport(reportDate)
      setSendResult(res)
    } catch (err: any) { setSendResult({ success: false, message: err.message }) } finally { setSendingReport(false) }
  }

  const handleChartToggle = (chartType: string) => {
    setSelectedCharts(prev => {
      if (chartType === 'all') return prev.includes('all') ? [] : ['all']
      const filtered = prev.filter(c => c !== 'all')
      return filtered.includes(chartType) ? filtered.filter(c => c !== chartType) : [...filtered, chartType]
    })
  }

  const handleSendChartReport = async () => {
    if (!config.whatsapp_phone?.length) return alert('Add at least one WhatsApp number.')
    if (!selectedCharts.length) return alert('Select at least one chart type.')
    const monthName = new Date(parseInt(chartYear), parseInt(chartMonth) - 1).toLocaleString('default', { month: 'long', year: 'numeric' })
    if (!confirm(`Send chart report for ${monthName}?`)) return
    try {
      setSendingChartReport(true)
      setChartSendResult(null)
      const res = await sendChartReport(chartYear, chartMonth, selectedCharts)
      setChartSendResult(res)
    } catch (err: any) { setChartSendResult({ success: false, message: err.message }) } finally { setSendingChartReport(false) }
  }

  const renderConfigSection = (title: string, type: 'machine' | 'customer' | 'whatsapp_phone', options: ConfigOption[] = []) => (
    <div className="config-section-card">
      <h3 className="config-section-title">{title}</h3>
      <div className="config-add-group">
        <input
          className="config-add-input"
          placeholder={type === 'whatsapp_phone' ? '+919876543210' : `Add new ${type}...`}
          value={newValues[type]}
          onChange={e => setNewValues({ ...newValues, [type]: e.target.value })}
          onKeyPress={e => e.key === 'Enter' && handleAdd(type)}
        />
        <button className="config-add-button" onClick={() => handleAdd(type)}>
          <Plus size={16} />
          <span>Add</span>
        </button>
      </div>

      <div className="config-items-list">
        {options.length === 0 ? (
          <p className="text-gray-400 text-center py-6 text-sm italic">No {type}s configured</p>
        ) : (
          options.map(opt => (
            <div key={opt.id} className="config-item-row">
              <span className="config-item-value">{opt.optionValue}</span>
              <div className="config-action-btns">
                <button className="config-icon-btn edit" onClick={() => handleEdit(opt)}>
                  <Edit size={16} className="text-blue-600" />
                </button>
                <button className="config-icon-btn delete" onClick={() => handleDelete(opt.id)}>
                  <Trash2 size={16} className="text-red-600" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )

  if (loading) return <LoadingSpinner />

  return (
    <div className="w-full pb-10">
      <Header
        title="Ganapathy process"
        breadcrumbs={[{ label: 'Dyeing' }, { label: 'Configuration', active: true }]}
        showSearch={false}
      />
      <div className="page-content">
        <div className="page-header" style={{ marginBottom: '24px' }}>
          <div>
            <h1 className="page-title" style={{ fontSize: '28px', fontWeight: 700, margin: 0 }}>Configuration</h1>
            <p className="page-subtitle" style={{ color: '#6b7280', fontSize: '14px', marginTop: '4px' }}>Manage machines, customers, and reports</p>
          </div>
        </div>

        <div className="config-container mb-12">
          {renderConfigSection("Machines", "machine", config.machine)}
          {renderConfigSection("Customers", "customer", config.customer)}
          {renderConfigSection("WhatsApp Numbers", "whatsapp_phone", config.whatsapp_phone)}
        </div>

        {/* WhatsApp Daily Report Section */}
        <div className="report-section-card" style={{ margin: "20px 0px" }}>
          <div className="report-header">
            <MessageSquare size={20} />
            <span>Send Daily Report via WhatsApp</span>
          </div>

          <div className="form-group">
            <label className="form-label">Report Date</label>
            <div className="flex gap-4 items-center">
              <input type="date" className="form-input flex-1" value={reportDate} onChange={e => setReportDate(e.target.value)} />
              <button
                className="send-btn"
                onClick={handleSendWhatsAppReport}
                disabled={sendingReport || !config.whatsapp_phone?.length}
              >
                {sendingReport ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />}
                <span>{sendingReport ? "Sending..." : "Send Report"}</span>
              </button>
            </div>
          </div>

          <div className="report-subtext">
            Report will be sent to {config.whatsapp_phone?.length || 0} configured phone number(s)
          </div>

          {sendResult && (
            <div className={`mt-4 p-4 rounded-lg text-sm ${sendResult.success ? 'bg-green-50 text-green-800 border border-green-100' : 'bg-red-50 text-red-800 border border-red-100'}`}>
              <strong>{sendResult.success ? 'Success!' : 'Failed!'}</strong> {sendResult.message}
            </div>
          )}
        </div>

        {/* Chart Report Section */}
        <div className="report-section-card">
          <div className="report-header">
            <PieChart size={20} />
            <span>Send Chart Report via WhatsApp</span>
          </div>

          <div className="report-form-grid monthly mb-6">
            <div className="form-group">
              <label className="form-label">Year</label>
              <select className="form-select" value={chartYear} onChange={e => setChartYear(e.target.value)}>
                {Array.from({ length: 5 }, (_, i) => 2026 - i).map(y => <option key={y} value={y.toString()}>{y}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Month</label>
              <select className="form-select" value={chartMonth} onChange={e => setChartMonth(e.target.value)}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                  <option key={m} value={m.toString()}>{new Date(2000, m - 1).toLocaleString('default', { month: 'long' })}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="mb-6">
            <label className="form-label block mb-3">Select Charts to Send</label>
            <div className="flex flex-wrap gap-6">
              {['Process Chart', 'Customer Chart', 'Color Chart', 'All (Consolidated)'].map(label => {
                const type = label.split(' ')[0].toLowerCase() === 'all' ? 'all' : label.split(' ')[0].toLowerCase()
                return (
                  <label key={label} className="flex items-center gap-3 cursor-pointer group">
                    <div className="relative flex items-center">
                      <input
                        type="checkbox"
                        className="w-5 h-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        checked={selectedCharts.includes(type)}
                        onChange={() => handleChartToggle(type)}
                        disabled={selectedCharts.includes('all') && type !== 'all'}
                      />
                    </div>
                    <span className="text-sm font-medium text-gray-700 group-hover:text-blue-600 transition-colors">{label}</span>
                  </label>
                )
              })}
            </div>
          </div>

          <button
            className="send-btn"
            style={{ width: 'auto', paddingLeft: '24px', paddingRight: '24px', margin: "20px 0px" }}
            onClick={handleSendChartReport}
            disabled={sendingChartReport || !config.whatsapp_phone?.length || !selectedCharts.length}
          >
            {sendingChartReport ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />}
            <span>{sendingChartReport ? "Sending Charts..." : "Send Chart Report"}</span>
          </button>

          <div className="report-subtext">
            Charts will be sent to {config.whatsapp_phone?.length || 0} configured phone number(s)
          </div>

          {chartSendResult && (
            <div className={`mt-4 p-4 rounded-lg text-sm ${chartSendResult.success ? 'bg-green-50 text-green-800 border border-green-100' : 'bg-red-50 text-red-800 border border-red-100'}`}>
              <strong>{chartSendResult.success ? 'Success!' : 'Failed!'}</strong> {chartSendResult.message}
            </div>
          )}
        </div>

        {/* Instructions Section */}
        <div className="instruction-card mt-8">
          <h4 className="instruction-title">How to use:</h4>
          <ul className="instruction-list">
            <li className="instruction-item">Add machines and customers that will appear in the dropdown when creating entries</li>
            <li className="instruction-item">These options will be available in the "Create Entry" form</li>
            <li className="instruction-item">Add WhatsApp phone numbers (with country code, e.g., 911234567890 for India, no + or spaces)</li>
            <li className="instruction-item">Use the "Send Report" button to send daily reports to all configured WhatsApp numbers</li>
            <li className="instruction-item">Use the "Send Chart Report" button to send pie chart images for a specific month/year</li>
          </ul>
        </div>

        <Modal
          isOpen={isEditDialogOpen}
          onClose={handleCancelEdit}
          title={`Edit ${editingOption?.configType === 'machine' ? 'Machine' : editingOption?.configType === 'customer' ? 'Customer' : 'Phone'}`}
        >
          <div className="form-group" style={{ padding: '20px 0' }}>
            <label className="form-label">New Value</label>
            <input
              className="form-input"
              value={editValue}
              onChange={e => setEditValue(e.target.value)}
              onKeyPress={e => e.key === 'Enter' && handleSaveEdit()}
              autoFocus
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
            <button className="btn btn-secondary" onClick={handleCancelEdit}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSaveEdit} disabled={!editValue.trim()}>Save Changes</button>
          </div>
        </Modal>
      </div>
    </div>
  )
}


