import { useState, useEffect } from "react"
import { Plus, Trash2, Loader2, MessageSquare, Send, Calendar } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  fetchAllConfig,
  createConfigOption,
  deleteConfigOption,
  sendWhatsAppReport,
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
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleDelete(option.id)}
                className="text-red-600 hover:text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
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
      <div className="container mx-auto py-6 px-4">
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
            <li>• You can delete unused options anytime</li>
          </ul>
        </div>
      </div>
    </div>
  )
}


