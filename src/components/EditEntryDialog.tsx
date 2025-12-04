import { useState, useEffect } from "react"
import { Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { TimePicker } from "@/components/ui/time-picker"
import { Checkbox } from "@/components/ui/checkbox"
import { fetchConfigByType, type ConfigOption } from "@/services/config"
import { type DyeingEntry } from "@/services/api"

interface EditEntryDialogProps {
  entry: DyeingEntry
  onUpdateEntry: (id: string, entry: Omit<DyeingEntry, "id">) => void
}

export function EditEntryDialog({ entry, onUpdateEntry }: EditEntryDialogProps) {
  // Parse existing process to determine BIO/HS selection
  const parseProcessToSelections = (process: string) => {
    // Handle both formats: with spaces ("Dyeing + Stent + Dry") and without ("Dyeing+Stent+Dry")
    const normalizedProcess = process.replace(/\s*\+\s*/g, "+")
    const hasBio = normalizedProcess.includes("Bio")
    const hasHs = normalizedProcess.includes("HS")
    return { bio: hasBio, hs: hasHs }
  }

  const initialSelections = parseProcessToSelections(entry.process)
  const [open, setOpen] = useState(false)
  const [formData, setFormData] = useState({
    date: entry.date,
    machine: entry.machine,
    color: entry.color,
    customer: entry.customer,
    dcNo: entry.dcNo,
    labNumber: entry.labNumber || "",
    weight: entry.weight,
    loadingTime: entry.loadingTime,
    unloadingTime: entry.unloadingTime,
    totalHours: entry.totalHours,
    process: entry.process,
    remarks: entry.remarks,
  })
  const [bioSelected, setBioSelected] = useState(initialSelections.bio)
  const [hsSelected, setHsSelected] = useState(initialSelections.hs)
  const [machineOptions, setMachineOptions] = useState<ConfigOption[]>([])
  const [customerOptions, setCustomerOptions] = useState<ConfigOption[]>([])

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const [machines, customers] = await Promise.all([
          fetchConfigByType('machine'),
          fetchConfigByType('customer')
        ])
        setMachineOptions(machines)
        setCustomerOptions(customers)
      } catch (error) {
        console.error('Error loading config options:', error)
      }
    }
    loadOptions()
  }, [])

  // Auto-generate process field based on BIO/HS selection
  useEffect(() => {
    let processValue = "Dyeing+Stent+Dry" // Default when neither is selected
    if (bioSelected && hsSelected) {
      processValue = "HS+Dyeing+Bio+Stent+Dry"
    } else if (hsSelected) {
      processValue = "HS+Dyeing+Stent+Dry"
    } else if (bioSelected) {
      processValue = "Dyeing+Bio+Stent+Dry"
    }
    setFormData((prev) => ({ ...prev, process: processValue }))
  }, [bioSelected, hsSelected])

  // Update form data when entry changes
  useEffect(() => {
    const selections = parseProcessToSelections(entry.process)
    setFormData({
      date: entry.date,
      machine: entry.machine,
      color: entry.color,
      customer: entry.customer,
      dcNo: entry.dcNo,
      labNumber: entry.labNumber || "",
      weight: entry.weight,
      loadingTime: entry.loadingTime,
      unloadingTime: entry.unloadingTime,
      totalHours: entry.totalHours,
      process: entry.process,
      remarks: entry.remarks,
    })
    setBioSelected(selections.bio)
    setHsSelected(selections.hs)
  }, [entry])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onUpdateEntry(entry.id, formData)
    setOpen(false)
  }

  const calculateTotalHours = (loading: string, unloading: string) => {
    if (!loading || !unloading) return ""
    
    // Parse time strings (HH:MM format)
    const [loadHours, loadMinutes] = loading.split(":").map(Number)
    const [unloadHours, unloadMinutes] = unloading.split(":").map(Number)
    
    // Convert to minutes
    const loadingTotalMinutes = loadHours * 60 + loadMinutes
    let unloadingTotalMinutes = unloadHours * 60 + unloadMinutes
    
    // Handle case where unloading is next day (e.g., loading at 23:00, unloading at 02:00)
    if (unloadingTotalMinutes < loadingTotalMinutes) {
      unloadingTotalMinutes += 24 * 60 // Add 24 hours
    }
    
    // Calculate difference in minutes
    const diffMinutes = unloadingTotalMinutes - loadingTotalMinutes
    
    // Convert to hours with decimal (rounded to 2 decimal places)
    const totalHours = diffMinutes / 60
    
    // Return as decimal rounded to 2 decimal places
    return totalHours.toFixed(2)
  }

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target
    setFormData((prev) => {
      const updated = { ...prev, [name]: value }
      
      // Auto-calculate total hours when loading or unloading time changes
      if (name === "loadingTime" || name === "unloadingTime") {
        const loadingTime = name === "loadingTime" ? value : prev.loadingTime
        const unloadingTime = name === "unloadingTime" ? value : prev.unloadingTime
        updated.totalHours = calculateTotalHours(loadingTime, unloadingTime)
      }
      
      return updated
    })
  }

  const handleSelectChange = (name: string, value: string) => {
    setFormData((prev) => {
      const updated = { ...prev, [name]: value }
      
      // Auto-calculate total hours if changing time fields
      if (name === "loadingTime" || name === "unloadingTime") {
        const loadingTime = name === "loadingTime" ? value : prev.loadingTime
        const unloadingTime = name === "unloadingTime" ? value : prev.unloadingTime
        updated.totalHours = calculateTotalHours(loadingTime, unloadingTime)
      }
      
      return updated
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <Pencil className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Entry</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="date">Date</Label>
              <Input
                id="date"
                name="date"
                type="date"
                value={formData.date}
                onChange={handleChange}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="machine">Machine</Label>
              <Select
                value={formData.machine}
                onValueChange={(value) => handleSelectChange("machine", value)}
                required
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a machine" />
                </SelectTrigger>
                <SelectContent>
                  {machineOptions.length === 0 ? (
                    <div className="py-2 px-3 text-sm text-gray-500">
                      No machines configured. Add them in Config page.
                    </div>
                  ) : (
                    machineOptions.map((option) => (
                      <SelectItem key={option.id} value={option.optionValue}>
                        {option.optionValue}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="color">Color</Label>
              <Input
                id="color"
                name="color"
                value={formData.color}
                onChange={handleChange}
                placeholder="Enter color"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="customer">Customer</Label>
              <Select
                value={formData.customer}
                onValueChange={(value) => handleSelectChange("customer", value)}
                required
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a customer" />
                </SelectTrigger>
                <SelectContent>
                  {customerOptions.length === 0 ? (
                    <div className="py-2 px-3 text-sm text-gray-500">
                      No customers configured. Add them in Config page.
                    </div>
                  ) : (
                    customerOptions.map((option) => (
                      <SelectItem key={option.id} value={option.optionValue}>
                        {option.optionValue}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="dcNo">D.C. NO</Label>
              <Input
                id="dcNo"
                name="dcNo"
                value={formData.dcNo}
                onChange={handleChange}
                placeholder="Enter D.C. number"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="labNumber">Lab Number</Label>
              <Input
                id="labNumber"
                name="labNumber"
                value={formData.labNumber}
                onChange={handleChange}
                placeholder="Enter lab number"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="weight">Weight</Label>
              <Input
                id="weight"
                name="weight"
                value={formData.weight}
                onChange={handleChange}
                placeholder="Enter weight (kg)"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="loadingTime">Loading Time</Label>
              <TimePicker
                value={formData.loadingTime}
                onChange={(value) => handleSelectChange("loadingTime", value)}
                placeholder="Select loading time"
              />
              <p className="text-xs text-gray-500">
                Select the loading start time
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="unloadingTime">Unloading Time</Label>
              <TimePicker
                value={formData.unloadingTime}
                onChange={(value) => handleSelectChange("unloadingTime", value)}
                placeholder="Select unloading time"
              />
              <p className="text-xs text-gray-500">
                Select the unloading end time
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="totalHours">Total Hours</Label>
              <Input
                id="totalHours"
                name="totalHours"
                value={formData.totalHours}
                onChange={handleChange}
                placeholder="Auto-calculated"
                readOnly
                className="bg-gray-50"
              />
              <p className="text-xs text-gray-500">
                Automatically calculated from loading/unloading time
              </p>
            </div>
            <div className="space-y-2">
              <Label>Process Options</Label>
              <div className="flex gap-4 pt-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="bio-edit"
                    checked={bioSelected}
                    onCheckedChange={(checked) => setBioSelected(checked as boolean)}
                  />
                  <Label
                    htmlFor="bio-edit"
                    className="text-sm font-normal cursor-pointer"
                  >
                    BIO
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="hs-edit"
                    checked={hsSelected}
                    onCheckedChange={(checked) => setHsSelected(checked as boolean)}
                  />
                  <Label
                    htmlFor="hs-edit"
                    className="text-sm font-normal cursor-pointer"
                  >
                    HS
                  </Label>
                </div>
              </div>
              <p className="text-xs text-gray-500">
                Select BIO, HS, or both to auto-generate the process type
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="process">Process</Label>
              <Input
                id="process"
                name="process"
                value={formData.process}
                placeholder="Auto-generated from BIO/HS selection"
                readOnly
                className="bg-gray-50"
                required
              />
              <p className="text-xs text-gray-500">
                Automatically generated based on BIO/HS selection
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="remarks">Remarks</Label>
            <Textarea
              id="remarks"
              name="remarks"
              value={formData.remarks}
              onChange={handleChange}
              placeholder="Enter any remarks or notes"
              rows={3}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Update Entry</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

