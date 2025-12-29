import { useState, useEffect } from "react"
import { Plus, Trash2, Loader2, MessageSquare, Send, Calendar, PieChart, Edit } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  fetchAllConfig,
  createConfigOption,
  updateConfigOption,
  deleteConfigOption,
  sendWhatsAppReport,
  sendChartReport,
  type ConfigOption,
} from "@/services/config"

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
  
  // Chart report state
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

  useEffect(() => {
    loadConfig()
  }, [])

  const loadConfig = async () => {
    try {
      setLoading(true)
      const data = await fetchAllConfig()
      setConfig(data)
    } catch (error) {
      console.error('Error loading config:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleAdd = async (type: 'machine' | 'customer' | 'whatsapp_phone') => {
    const value = newValues[type].trim()
    if (!value) return

    try {
      await createConfigOption(type, value)
      setNewValues({ ...newValues, [type]: "" })
      await loadConfig()
    } catch (error: any) {
      alert(error.message || 'Failed to add option')
    }
  }

  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to delete this option?')) return

    try {
      await deleteConfigOption(id)
      await loadConfig()
    } catch (error) {
      alert('Failed to delete option')
    }
  }

  const handleEdit = (option: ConfigOption) => {
    setEditingOption(option)
    setEditValue(option.optionValue)
    setIsEditDialogOpen(true)
  }

  const handleSaveEdit = async () => {
    if (!editingOption || !editValue.trim()) return

    try {
      await updateConfigOption(editingOption.id, { optionValue: editValue.trim() })
      setIsEditDialogOpen(false)
      setEditingOption(null)
      setEditValue("")
      await loadConfig()
    } catch (error: any) {
      alert(error.message || 'Failed to update option')
    }
  }

  const handleCancelEdit = () => {
    setIsEditDialogOpen(false)
    setEditingOption(null)
    setEditValue("")
  }

  const handleSendWhatsAppReport = async () => {
    if (!config.whatsapp_phone || config.whatsapp_phone.length === 0) {
      alert('Please add at least one WhatsApp phone number before sending a report.')
      return
    }

    if (!confirm(`Send daily report for ${reportDate} to ${config.whatsapp_phone.length} phone number(s)?`)) {
      return
    }

    try {
      setSendingReport(true)
      setSendResult(null)
      const result = await sendWhatsAppReport(reportDate)
      setSendResult({
        success: result.success,
        message: result.message,
        successCount: result.successCount,
        failureCount: result.failureCount,
        totalNumbers: result.totalNumbers
      })
    } catch (error: any) {
      setSendResult({
        success: false,
        message: error.message || 'Failed to send WhatsApp report'
      })
    } finally {
      setSendingReport(false)
    }
  }

  const handleChartToggle = (chartType: string) => {
    setSelectedCharts(prev => {
      if (chartType === 'all') {
        // If "all" is already selected, unselect it
        if (prev.includes('all')) {
          return []
        } else {
          // If "all" is not selected, select only "all"
          return ['all']
        }
      } else {
        // If selecting individual chart, remove "all" if present
        const filtered = prev.filter(c => c !== 'all')
        if (filtered.includes(chartType)) {
          // If unchecking, remove it
          const newSelection = filtered.filter(c => c !== chartType)
          return newSelection
        } else {
          // If checking, add it
          return [...filtered, chartType]
        }
      }
    })
  }

  const handleSendChartReport = async () => {
    if (!config.whatsapp_phone || config.whatsapp_phone.length === 0) {
      alert('Please add at least one WhatsApp phone number before sending a report.')
      return
    }

    if (selectedCharts.length === 0) {
      alert('Please select at least one chart type (Process, Customer, Color, or All).')
      return
    }

    const monthName = new Date(parseInt(chartYear), parseInt(chartMonth) - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    if (!confirm(`Send chart report for ${monthName} to ${config.whatsapp_phone.length} phone number(s)?`)) {
      return
    }

    try {
      setSendingChartReport(true)
      setChartSendResult(null)
      const result = await sendChartReport(chartYear, chartMonth, selectedCharts)
      setChartSendResult({
        success: result.success,
        message: result.message,
        successCount: result.successCount,
        failureCount: result.failureCount,
        totalNumbers: result.totalNumbers
      })
    } catch (error: any) {
      setChartSendResult({
        success: false,
        message: error.message || 'Failed to send chart report'
      })
    } finally {
      setSendingChartReport(false)
    }
  }

  const renderConfigSection = (
    title: string,
    type: 'machine' | 'customer' | 'whatsapp_phone',
    options: ConfigOption[] = []
  ) => (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">{title}</h3>
      
      {/* Add new option */}
      <div className="mb-4 flex gap-2">
        <Input
          placeholder={
            type === 'whatsapp_phone' 
              ? 'Add phone number (e.g., 911234567890 with country code, no +)' 
              : `Add new ${type}...`
          }
          value={newValues[type]}
          onChange={(e) => setNewValues({ ...newValues, [type]: e.target.value })}
          onKeyPress={(e) => e.key === 'Enter' && handleAdd(type)}
          type={type === 'whatsapp_phone' ? 'tel' : 'text'}
        />
        <Button onClick={() => handleAdd(type)}>
          <Plus className="h-4 w-4 mr-2" />
          Add
        </Button>
      </div>

      {/* List of options */}
      <div className="space-y-2">
        {options.length === 0 ? (
          <p className="text-sm text-gray-500 py-4 text-center">
            No {type}s configured yet
          </p>
        ) : (
          options.map((option) => (
            <div
              key={option.id}
              className="flex items-center justify-between p-3 border rounded-md hover:bg-gray-50"
            >
              <span className="text-sm font-medium text-gray-900">
                {option.optionValue}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleEdit(option)}
                  className="text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                >
                  <Edit className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDelete(option.id)}
                  className="text-red-600 hover:text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      <p className="text-xs text-gray-500 mt-4">
        Total: {options.length} {type}(s)
      </p>
    </div>
  )

  if (loading) {
    return (
      <div className="min-h-full bg-gray-50 flex items-center justify-center">
        <div className="flex items-center gap-2">
          <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
          <span className="text-gray-600">Loading configuration...</span>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-full bg-gray-50">
      <div className="w-full py-6 px-4 md:px-6 lg:px-8 xl:px-12 2xl:px-16">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Configuration</h1>
          <p className="text-gray-500 mt-1">
            Manage dropdown options for machines and customers
          </p>
        </div>

        {/* Config Sections */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {renderConfigSection("Machines", "machine", config.machine)}
          {renderConfigSection("Customers", "customer", config.customer)}
          {renderConfigSection("WhatsApp Phone Numbers", "whatsapp_phone", config.whatsapp_phone)}
        </div>

        {/* WhatsApp Report Section */}
        <div className="mt-6 bg-white rounded-lg shadow p-6">
          <div className="flex items-center gap-2 mb-4">
            <MessageSquare className="h-5 w-5 text-primary" />
            <h3 className="text-lg font-semibold text-gray-900">Send Daily Report via WhatsApp</h3>
          </div>
          
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <Label htmlFor="report-date" className="mb-2 block">Report Date</Label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    id="report-date"
                    type="date"
                    value={reportDate}
                    onChange={(e) => setReportDate(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
              <div className="flex items-end">
                <Button
                  onClick={handleSendWhatsAppReport}
                  disabled={sendingReport || !config.whatsapp_phone || config.whatsapp_phone.length === 0}
                  className="min-w-[200px]"
                >
                  {sendingReport ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4 mr-2" />
                      Send Report
                    </>
                  )}
                </Button>
              </div>
            </div>

            {config.whatsapp_phone && config.whatsapp_phone.length > 0 && (
              <p className="text-sm text-gray-600">
                Report will be sent to {config.whatsapp_phone.length} configured phone number(s)
              </p>
            )}

            {sendResult && (
              <div className={`p-4 rounded-lg ${
                sendResult.success 
                  ? 'bg-green-50 border border-green-200' 
                  : 'bg-red-50 border border-red-200'
              }`}>
                <p className={`font-medium ${
                  sendResult.success ? 'text-green-900' : 'text-red-900'
                }`}>
                  {sendResult.message}
                </p>
                {sendResult.successCount !== undefined && sendResult.failureCount !== undefined && (
                  <p className="text-sm mt-2 text-gray-700">
                    Success: {sendResult.successCount} | Failed: {sendResult.failureCount} | Total: {sendResult.totalNumbers}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Chart Report Section */}
        <div className="mt-6 bg-white rounded-lg shadow p-6">
          <div className="flex items-center gap-2 mb-4">
            <PieChart className="h-5 w-5 text-primary" />
            <h3 className="text-lg font-semibold text-gray-900">Send Chart Report via WhatsApp</h3>
          </div>
          
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="chart-year">Year</Label>
                <Select value={chartYear} onValueChange={setChartYear}>
                  <SelectTrigger id="chart-year">
                    <SelectValue placeholder="Select year" />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: 10 }, (_, i) => {
                      const year = new Date().getFullYear() - i;
                      return (
                        <SelectItem key={year} value={year.toString()}>
                          {year}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="chart-month">Month</Label>
                <Select value={chartMonth} onValueChange={setChartMonth}>
                  <SelectTrigger id="chart-month">
                    <SelectValue placeholder="Select month" />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: 12 }, (_, i) => {
                      const monthNum = i + 1;
                      const monthName = new Date(2000, i, 1).toLocaleDateString('en-US', { month: 'long' });
                      return (
                        <SelectItem key={monthNum} value={monthNum.toString()}>
                          {monthName}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Select Charts to Send</Label>
              <div className="flex gap-6">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="chart-process"
                    checked={selectedCharts.includes('process')}
                    onCheckedChange={() => handleChartToggle('process')}
                    disabled={selectedCharts.includes('all')}
                  />
                  <Label htmlFor="chart-process" className="text-sm font-normal cursor-pointer">
                    Process Chart
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="chart-customer"
                    checked={selectedCharts.includes('customer')}
                    onCheckedChange={() => handleChartToggle('customer')}
                    disabled={selectedCharts.includes('all')}
                  />
                  <Label htmlFor="chart-customer" className="text-sm font-normal cursor-pointer">
                    Customer Chart
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="chart-color"
                    checked={selectedCharts.includes('color')}
                    onCheckedChange={() => handleChartToggle('color')}
                    disabled={selectedCharts.includes('all')}
                  />
                  <Label htmlFor="chart-color" className="text-sm font-normal cursor-pointer">
                    Color Chart
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="chart-all"
                    checked={selectedCharts.includes('all')}
                    onCheckedChange={() => handleChartToggle('all')}
                  />
                  <Label htmlFor="chart-all" className="text-sm font-normal cursor-pointer">
                    All (Consolidated)
                  </Label>
                </div>
              </div>
            </div>

            <div className="flex items-end">
              <Button
                onClick={handleSendChartReport}
                disabled={sendingChartReport || !config.whatsapp_phone || config.whatsapp_phone.length === 0 || selectedCharts.length === 0}
                className="min-w-[200px]"
              >
                {sendingChartReport ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4 mr-2" />
                    Send Chart Report
                  </>
                )}
              </Button>
            </div>

            {config.whatsapp_phone && config.whatsapp_phone.length > 0 && (
              <p className="text-sm text-gray-600">
                Charts will be sent to {config.whatsapp_phone.length} configured phone number(s)
              </p>
            )}

            {chartSendResult && (
              <div className={`p-4 rounded-lg ${
                chartSendResult.success 
                  ? 'bg-green-50 border border-green-200' 
                  : 'bg-red-50 border border-red-200'
              }`}>
                <p className={`font-medium ${
                  chartSendResult.success ? 'text-green-900' : 'text-red-900'
                }`}>
                  {chartSendResult.message}
                </p>
                {chartSendResult.successCount !== undefined && chartSendResult.failureCount !== undefined && (
                  <p className="text-sm mt-2 text-gray-700">
                    Success: {chartSendResult.successCount} | Failed: {chartSendResult.failureCount} | Total: {chartSendResult.totalNumbers}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Help Text */}
        <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
          <h4 className="text-sm font-medium text-blue-900 mb-2">
            How to use:
          </h4>
          <ul className="text-sm text-blue-800 space-y-1">
            <li>• Add machines and customers that will appear in the dropdown when creating entries</li>
            <li>• These options will be available in the "Create Entry" form</li>
            <li>• Add WhatsApp phone numbers (with country code, e.g., 911234567890 for India, no + or spaces)</li>
            <li>• Use the "Send Report" button to send daily reports to all configured WhatsApp numbers</li>
            <li>• Use the "Send Chart Report" button to send pie chart images for a specific month/year</li>
            <li>• Click the edit icon to modify existing options</li>
            <li>• You can delete unused options anytime</li>
          </ul>
        </div>
      </div>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Edit {editingOption?.configType === 'machine' ? 'Machine' : editingOption?.configType === 'customer' ? 'Customer' : 'Phone Number'}
            </DialogTitle>
            <DialogDescription>
              Update the value for this option.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="edit-value">
                {editingOption?.configType === 'machine' ? 'Machine Name' : editingOption?.configType === 'customer' ? 'Customer Name' : 'Phone Number'}
              </Label>
              <Input
                id="edit-value"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSaveEdit()}
                type={editingOption?.configType === 'whatsapp_phone' ? 'tel' : 'text'}
                placeholder={
                  editingOption?.configType === 'whatsapp_phone'
                    ? 'Phone number (e.g., 911234567890 with country code, no +)'
                    : `Enter ${editingOption?.configType} name...`
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={handleCancelEdit}>
              Cancel
            </Button>
            <Button onClick={handleSaveEdit} disabled={!editValue.trim()}>
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}


