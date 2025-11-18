import { useState } from "react"
import { FileDown, Calendar } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { DyeingEntry } from "./CreateEntryDialog"
import { exportTableToPDF } from "@/utils/pdfExport"

interface ExportPDFDialogProps {
  entries: DyeingEntry[]
  disabled?: boolean
}

export function ExportPDFDialog({ entries, disabled }: ExportPDFDialogProps) {
  const [open, setOpen] = useState(false)
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")

  // Get min and max dates from entries
  const getDateRange = () => {
    if (entries.length === 0) return { min: "", max: "" }
    
    // Normalize dates to YYYY-MM-DD format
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

    // Filter by date range if specified
    if (startDate || endDate) {
      filteredEntries = entries.filter(entry => {
        if (!entry.date) return false
        
        // Normalize dates to YYYY-MM-DD format for comparison
        let entryDate = entry.date
        
        // Remove any time component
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

    // Generate filename with date range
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
      
      // Normalize dates to YYYY-MM-DD format for comparison
      const entryDate = entry.date.includes('T') 
        ? entry.date.split('T')[0] 
        : entry.date.substring(0, 10) // Handle both formats
      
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

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className="gap-2"
          disabled={disabled}
        >
          <FileDown className="h-4 w-4" />
          Export to PDF
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileDown className="h-5 w-5" />
            Export to PDF
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Info */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <p className="text-sm text-blue-900">
              Select a date range to export specific entries, or leave blank to export all {entries.length} entries.
            </p>
          </div>

          {/* Date Range Selectors */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="start-date" className="flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                Start Date
              </Label>
              <Input
                id="start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                min={minDate}
                max={endDate || maxDate}
              />
              <p className="text-xs text-gray-500">
                {minDate ? `Earliest: ${new Date(minDate).toLocaleDateString()}` : "No data"}
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="end-date" className="flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                End Date
              </Label>
              <Input
                id="end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                min={startDate || minDate}
                max={maxDate}
              />
              <p className="text-xs text-gray-500">
                {maxDate ? `Latest: ${new Date(maxDate).toLocaleDateString()}` : "No data"}
              </p>
            </div>
          </div>

          {/* Preview Info */}
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-900">
                  Entries to export:
                </p>
                {(startDate || endDate) && (
                  <p className="text-xs text-gray-600 mt-1">
                    {startDate && `From: ${new Date(startDate).toLocaleDateString()}`}
                    {startDate && endDate && " • "}
                    {endDate && `To: ${new Date(endDate).toLocaleDateString()}`}
                  </p>
                )}
              </div>
              <div className="text-2xl font-bold text-blue-600">
                {filteredCount}
              </div>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleReset}
              className="flex-1"
            >
              Clear Dates
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                // Get today's date in local timezone (not UTC)
                const today = new Date()
                const year = today.getFullYear()
                const month = String(today.getMonth() + 1).padStart(2, '0')
                const day = String(today.getDate()).padStart(2, '0')
                const todayStr = `${year}-${month}-${day}`
                
                setStartDate(todayStr)
                setEndDate(todayStr)
              }}
              className="flex-1"
            >
              Today
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                // Get today's date in local timezone
                const today = new Date()
                const todayYear = today.getFullYear()
                const todayMonth = String(today.getMonth() + 1).padStart(2, '0')
                const todayDay = String(today.getDate()).padStart(2, '0')
                const todayStr = `${todayYear}-${todayMonth}-${todayDay}`
                
                // Calculate 6 days ago (7 days including today)
                const weekAgo = new Date()
                weekAgo.setDate(weekAgo.getDate() - 6)
                const weekYear = weekAgo.getFullYear()
                const weekMonth = String(weekAgo.getMonth() + 1).padStart(2, '0')
                const weekDay = String(weekAgo.getDate()).padStart(2, '0')
                const weekAgoStr = `${weekYear}-${weekMonth}-${weekDay}`
                
                setStartDate(weekAgoStr)
                setEndDate(todayStr)
              }}
              className="flex-1"
            >
              Last 7 Days
            </Button>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setOpen(false)}
          >
            Cancel
          </Button>
          <Button
            onClick={handleExport}
            disabled={filteredCount === 0}
            className="gap-2"
          >
            <FileDown className="h-4 w-4" />
            Export {filteredCount > 0 && `(${filteredCount})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

