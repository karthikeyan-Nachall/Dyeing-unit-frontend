import { useState, useEffect } from "react"
import { Plus } from "lucide-react"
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ChevronDown, X } from "lucide-react"
import { fetchConfigByType, type ConfigOption } from "@/services/config"

export interface DyeingEntry {
  id: string
  date: string
  machine: string
  color: string
  customer: string
  dcNo: string
  labNumber?: string
  weight: string
  loadingTime: string
  unloadingTime: string
  totalHours: string
  process: string
  remarks: string
  editable?: boolean
  createdAt?: string
  updatedAt?: string
}

interface CreateEntryDialogProps {
  onCreateEntry: (entry: Omit<DyeingEntry, "id">) => void
}

const PROCESS_OPTIONS = [
  "Double Dyeing",
  "Dyeing",
  "Bio",
  "Heatsetting",
  "Stenter",
  "Dryer",
  "Gum Cutting",
  "HotWash",
  "Cold Wash",
  "Bleaching",
  "Elastomeric Finish",
  "Dry on Wet Finish",
  "Reprocess",
  "Rewash",
  "Double Biowash"
]

export function CreateEntryDialog({ onCreateEntry }: CreateEntryDialogProps) {
  const [open, setOpen] = useState(false)
  const [formData, setFormData] = useState({
    date: "",
    machine: "",
    color: "",
    customer: "",
    dcNo: "",
    labNumber: "",
    weight: "",
    loadingTime: "",
    unloadingTime: "",
    totalHours: "",
    process: "",
    remarks: "",
  })
  const [selectedProcessOptions, setSelectedProcessOptions] = useState<Set<string>>(new Set())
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

  // Auto-generate process field based on selected process options
  useEffect(() => {
    if (selectedProcessOptions.size > 0) {
      const processValue = Array.from(selectedProcessOptions).join("+")
      setFormData((prev) => ({ ...prev, process: processValue }))
    } else {
      setFormData((prev) => ({ ...prev, process: "" }))
    }
  }, [selectedProcessOptions])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    
    // Validate required fields
    if (!formData.machine) {
      alert("Please select a machine")
      return
    }
    if (!formData.customer) {
      alert("Please select a customer")
      return
    }
    if (!formData.loadingTime || !formData.unloadingTime) {
      alert("Please select both loading time and unloading time")
      return
    }
    
    onCreateEntry(formData)
    // Reset form
    setFormData({
      date: "",
      machine: "",
      color: "",
      customer: "",
      dcNo: "",
      labNumber: "",
      weight: "",
      loadingTime: "",
      unloadingTime: "",
      totalHours: "",
      process: "",
      remarks: "",
    })
    setSelectedProcessOptions(new Set())
    setOpen(false)
  }

  const handleProcessOptionToggle = (option: string) => {
    setSelectedProcessOptions((prev) => {
      const newSet = new Set(prev)
      if (newSet.has(option)) {
        newSet.delete(option)
      } else {
        newSet.add(option)
      }
      return newSet
    })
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
        <Button className="gap-2">
          <Plus className="h-4 w-4" />
          Create Entry
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create New Entry</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="date">Date <span className="text-red-500">*</span></Label>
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
              <Label htmlFor="machine">Machine <span className="text-red-500">*</span></Label>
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
              <Label htmlFor="color">Color <span className="text-red-500">*</span></Label>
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
              <Label htmlFor="customer">Customer <span className="text-red-500">*</span></Label>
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
              <Label htmlFor="dcNo">D.C. NO <span className="text-red-500">*</span></Label>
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
              <Label htmlFor="weight">Weight <span className="text-red-500">*</span></Label>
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
              <Label htmlFor="loadingTime">Loading Time <span className="text-red-500">*</span></Label>
              <TimePicker
                value={formData.loadingTime}
                onChange={(value) => handleSelectChange("loadingTime", value)}
                placeholder="Select loading time"
                required
              />
              <p className="text-xs text-gray-500">
                Select the loading start time
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="unloadingTime">Unloading Time <span className="text-red-500">*</span></Label>
              <TimePicker
                value={formData.unloadingTime}
                onChange={(value) => handleSelectChange("unloadingTime", value)}
                placeholder="Select unloading time"
                required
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
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    className="w-full justify-between font-normal"
                  >
                    <span className="truncate">
                      {selectedProcessOptions.size > 0
                        ? `${selectedProcessOptions.size} option${selectedProcessOptions.size > 1 ? 's' : ''} selected`
                        : "Select process options"}
                    </span>
                    <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[400px] p-0" align="start">
                  <div className="max-h-64 overflow-y-auto overflow-x-hidden p-2 process-dropdown-scrollable">
                    <div className="grid grid-cols-2 gap-2">
                      {PROCESS_OPTIONS.map((option) => (
                        <div key={option} className="flex items-center space-x-2 p-2 rounded hover:bg-accent">
                          <Checkbox
                            id={`process-${option}`}
                            checked={selectedProcessOptions.has(option)}
                            onCheckedChange={() => handleProcessOptionToggle(option)}
                          />
                          <Label
                            htmlFor={`process-${option}`}
                            className="text-sm font-normal cursor-pointer flex-1"
                          >
                            {option}
                          </Label>
                        </div>
                      ))}
                    </div>
                  </div>
                  {selectedProcessOptions.size > 0 && (
                    <div className="border-t p-2 flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">
                        {selectedProcessOptions.size} selected
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 text-xs"
                        onClick={(e) => {
                          e.preventDefault()
                          setSelectedProcessOptions(new Set())
                        }}
                      >
                        Clear all
                      </Button>
                    </div>
                  )}
                </PopoverContent>
              </Popover>
              {selectedProcessOptions.size > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {Array.from(selectedProcessOptions).map((option) => (
                    <div
                      key={option}
                      className="inline-flex items-center gap-1 px-2 py-1 bg-primary/10 text-primary rounded-md text-xs"
                    >
                      {option}
                      <button
                        type="button"
                        onClick={() => handleProcessOptionToggle(option)}
                        className="ml-1 hover:bg-primary/20 rounded-full p-0.5"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-xs text-gray-500">
                Select one or more options to auto-generate the process field
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="process">Process</Label>
              <Input
                id="process"
                name="process"
                value={formData.process}
                placeholder="Auto-generated from process options"
                readOnly
                className="bg-gray-50"
                required
              />
              <p className="text-xs text-gray-500">
                Automatically generated based on selected process options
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
            <Button type="submit">Create Entry</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

