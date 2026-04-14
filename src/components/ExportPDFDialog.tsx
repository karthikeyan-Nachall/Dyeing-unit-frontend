import { useState } from "react"
import { FileDown, Calendar, Info } from "lucide-react"
import Modal from "@/components/Modal"
import { DyeingEntry } from "@/services/dyeingApi"
import { exportTableToPDF } from "@/utils/pdfExport"

interface ExportPDFDialogProps {
  entries: DyeingEntry[]
  disabled?: boolean
}

export function ExportPDFDialog({ entries, disabled }: ExportPDFDialogProps) {
  const [open, setOpen] = useState(false)
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")

  const getDateRange = () => {
    if (entries.length === 0) return { min: "", max: "" }
    const dates = entries
      .map(e => e.date ? e.date.split('T')[0] : '')
      .filter(Boolean)
      .sort()
    return {
      min: dates[0] || "",
      max: dates[dates.length - 1] || ""
    }
  }

  const { min: minDate, max: maxDate } = getDateRange()

  const handleExport = () => {
    let filteredEntries = entries
    if (startDate || endDate) {
      filteredEntries = entries.filter(entry => {
        if (!entry.date) return false
        let entryDate = entry.date
        if (entryDate.includes('T')) {
          entryDate = entryDate.split('T')[0]
        } else if (entryDate.length > 10) {
          entryDate = entryDate.substring(0, 10)
        }
        if (startDate && endDate) {
          return entryDate >= startDate && entryDate <= endDate
        } else if (startDate) {
          return entryDate >= startDate
        } else if (endDate) {
          return entryDate <= endDate
        }
        return true
      })
    }

    if (filteredEntries.length === 0) {
      alert("No entries found for the selected date range.")
      return
    }

    let filename = "dyeing-entries"
    if (startDate && endDate) {
      filename = `dyeing-entries-${startDate}-to-${endDate}.pdf`
    } else if (startDate) {
      filename = `dyeing-entries-from-${startDate}.pdf`
    } else if (endDate) {
      filename = `dyeing-entries-until-${endDate}.pdf`
    } else {
      filename = `dyeing-entries-${new Date().toISOString().split('T')[0]}.pdf`
    }

    exportTableToPDF({
      entries: filteredEntries,
      filename,
      startDate: startDate || undefined,
      endDate: endDate || undefined
    })

    setOpen(false)
  }

  const handleReset = () => {
    setStartDate("")
    setEndDate("")
  }

  const getFilteredCount = () => {
    if (!startDate && !endDate) return entries.length
    let count = 0
    entries.forEach(entry => {
      if (!entry.date) return
      const entryDate = entry.date.includes('T')
        ? entry.date.split('T')[0]
        : entry.date.substring(0, 10)
      if (startDate && endDate) {
        if (entryDate >= startDate && entryDate <= endDate) count++
      } else if (startDate) {
        if (entryDate >= startDate) count++
      } else if (endDate) {
        if (entryDate <= endDate) count++
      }
    })
    return count
  }

  const filteredCount = getFilteredCount()

  const handleSetToday = () => {
    const today = new Date()
    const todayStr = today.toISOString().split('T')[0]
    setStartDate(todayStr)
    setEndDate(todayStr)
  }

  const handleSetLast7Days = () => {
    const today = new Date()
    const todayStr = today.toISOString().split('T')[0]
    const weekAgo = new Date()
    weekAgo.setDate(weekAgo.getDate() - 6)
    const weekAgoStr = weekAgo.toISOString().split('T')[0]
    setStartDate(weekAgoStr)
    setEndDate(todayStr)
  }

  return (
    <>
      <button
        className="btn btn-secondary"
        onClick={() => setOpen(true)}
        disabled={disabled}
        style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
      >
        <FileDown size={16} /> Export to PDF
      </button>

      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title="Export to PDF"
        subtitle="Download report for specific date ranges"
        width="500px"
        footer={
          <div style={{ display: 'flex', gap: '12px' }}>
            <button className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={handleExport} disabled={filteredCount === 0}>
              Export {filteredCount > 0 && `(${filteredCount})`}
            </button>
          </div>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="info-card">
            <Info size={16} />
            <span>Select a date range to filter entries, or leave blank to export all {entries.length} records.</span>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label flex items-center gap-2">
                <Calendar size={14} /> Start Date
              </label>
              <input
                type="date"
                className="form-input"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                min={minDate}
                max={endDate || maxDate}
              />
            </div>
            <div className="form-group">
              <label className="form-label flex items-center gap-2">
                <Calendar size={14} /> End Date
              </label>
              <input
                type="date"
                className="form-input"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                min={startDate || minDate}
                max={maxDate}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn btn-secondary" style={{ flex: 1, padding: '6px' }} onClick={handleReset}>Clear</button>
            <button className="btn btn-secondary" style={{ flex: 1, padding: '6px' }} onClick={handleSetToday}>Today</button>
            <button className="btn btn-secondary" style={{ flex: 1, padding: '6px' }} onClick={handleSetLast7Days}>Last 7 Days</button>
          </div>

          <div className="info-card" style={{ background: '#f0f9ff', color: '#0369a1', borderColor: '#bae6fd' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
              <div>
                <p style={{ fontWeight: 600, fontSize: '14px', margin: 0 }}>Entries to export:</p>
                {(startDate || endDate) && (
                  <p style={{ fontSize: '12px', margin: '4px 0 0 0', opacity: 0.8 }}>
                    {startDate && `From: ${startDate}`}
                    {startDate && endDate && " to "}
                    {endDate && `To: ${endDate}`}
                  </p>
                )}
              </div>
              <span style={{ fontSize: '24px', fontWeight: 700 }}>{filteredCount}</span>
            </div>
          </div>
        </div>
      </Modal>
    </>
  )
}


