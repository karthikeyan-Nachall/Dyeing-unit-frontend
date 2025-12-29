import { useState, useEffect, useMemo } from "react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { CreateEntryDialog, DyeingEntry } from "./CreateEntryDialog"
import { EditEntryDialog } from "./EditEntryDialog"
import { ExportPDFDialog } from "./ExportPDFDialog"
import { fetchEntries, createEntry, updateEntry, deleteEntry, toggleEntryEditPermission } from "@/services/api"
import { useAuth } from "@/contexts/AuthContext"
import { Loader2, Search, Filter, Trash2, Sun, Moon, ChevronLeft, ChevronRight, Lock, Unlock } from "lucide-react"

export function DyeingOverview() {
  const { isAdmin } = useAuth()
  
  // Helper function to determine shift based on loading time
  const getShift = (loadingTime: string): 'day' | 'night' => {
    if (!loadingTime) return 'day'
    const hour = parseInt(loadingTime.split(':')[0])
    // Day shift: 6:00 AM - 6:00 PM (06:00 - 17:59)
    // Night shift: 6:00 PM - 6:00 AM (18:00 - 05:59)
    return hour >= 6 && hour < 18 ? 'day' : 'night'
  }

  const getShiftColor = (shift: 'day' | 'night'): string => {
    return shift === 'day' 
      ? 'bg-amber-50 hover:bg-amber-100' 
      : 'bg-blue-50 hover:bg-blue-100'
  }
  const [entries, setEntries] = useState<DyeingEntry[]>([])
  const [filteredEntries, setFilteredEntries] = useState<DyeingEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  // Pagination states
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)
  
  // Search and filter states
  const [searchTerm, setSearchTerm] = useState("")
  const [dateFilterSearch, setDateFilterSearch] = useState("")
  const [filters, setFilters] = useState<{
    date: string[]
    machine: string[]
    color: string[]
    customer: string[]
    dcNo: string[]
    process: string[]
  }>({
    date: [],
    machine: [],
    color: [],
    customer: [],
    dcNo: [],
    process: [],
  })

  // Get unique values for each filterable column
  const uniqueValues = useMemo(() => {
    return {
      date: Array.from(new Set(entries.map(e => {
        if (!e.date) return null
        return new Date(e.date).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      }).filter((v): v is string => Boolean(v)))).sort(),
      machine: Array.from(new Set(entries.map(e => e.machine).filter((v): v is string => Boolean(v)))).sort(),
      color: Array.from(new Set(entries.map(e => e.color).filter((v): v is string => Boolean(v)))).sort(),
      customer: Array.from(new Set(entries.map(e => e.customer).filter((v): v is string => Boolean(v)))).sort(),
      dcNo: Array.from(new Set(entries.map(e => e.dcNo).filter((v): v is string => Boolean(v)))).sort(),
      process: Array.from(new Set(entries.map(e => e.process).filter((v): v is string => Boolean(v)))).sort(),
    }
  }, [entries])

  // Fetch entries on component mount
  useEffect(() => {
    loadEntries()
  }, [])

  // Apply filters and search whenever entries, filters, or search term changes
  useEffect(() => {
    applyFiltersAndSearch()
    setCurrentPage(1) // Reset to first page when filters change
  }, [entries, filters, searchTerm])

  // Calculate pagination
  const totalPages = Math.ceil(filteredEntries.length / itemsPerPage)
  const startIndex = (currentPage - 1) * itemsPerPage
  const endIndex = startIndex + itemsPerPage
  const paginatedEntries = filteredEntries.slice(startIndex, endIndex)

  // Reset to first page if current page is out of bounds
  useEffect(() => {
    if (currentPage > totalPages && totalPages > 0) {
      setCurrentPage(1)
    }
  }, [totalPages, currentPage])

  const loadEntries = async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await fetchEntries()
      setEntries(data)
    } catch (err) {
      setError("Failed to load entries. Please make sure the backend server is running.")
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const applyFiltersAndSearch = () => {
    let filtered = [...entries]

    // Apply search
    if (searchTerm) {
      const search = searchTerm.toLowerCase()
      filtered = filtered.filter((entry) =>
        entry.machine?.toLowerCase().includes(search) ||
        entry.color?.toLowerCase().includes(search) ||
        entry.customer?.toLowerCase().includes(search) ||
        entry.dcNo?.toLowerCase().includes(search) ||
        entry.labNumber?.toLowerCase().includes(search) ||
        entry.process?.toLowerCase().includes(search) ||
        entry.remarks?.toLowerCase().includes(search)
      )
    }

    // Apply column filters
    if (filters.date.length > 0) {
      filtered = filtered.filter((entry) => {
        const formattedDate = new Date(entry.date).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
        return filters.date.includes(formattedDate)
      })
    }
    if (filters.machine.length > 0) {
      filtered = filtered.filter((entry) =>
        filters.machine.includes(entry.machine || "")
      )
    }
    if (filters.color.length > 0) {
      filtered = filtered.filter((entry) =>
        filters.color.includes(entry.color || "")
      )
    }
    if (filters.customer.length > 0) {
      filtered = filtered.filter((entry) =>
        filters.customer.includes(entry.customer || "")
      )
    }
    if (filters.dcNo.length > 0) {
      filtered = filtered.filter((entry) =>
        filters.dcNo.includes(entry.dcNo || "")
      )
    }
    if (filters.process.length > 0) {
      filtered = filtered.filter((entry) =>
        filters.process.includes(entry.process || "")
      )
    }

    setFilteredEntries(filtered)
  }

  const handleCreateEntry = async (newEntry: Omit<DyeingEntry, "id">) => {
    try {
      const createdEntry = await createEntry(newEntry)
      setEntries((prev) => [createdEntry, ...prev])
    } catch (err) {
      console.error("Failed to create entry:", err)
      alert("Failed to create entry. Please try again.")
    }
  }

  const handleUpdateEntry = async (id: string, updatedEntry: Omit<DyeingEntry, "id">) => {
    try {
      const updated = await updateEntry(id, updatedEntry)
      setEntries((prev) => prev.map((entry) => (entry.id === id ? updated : entry)))
    } catch (err) {
      console.error("Failed to update entry:", err)
      alert("Failed to update entry. Please try again.")
    }
  }

  const handleDeleteEntry = async (id: string) => {
    if (!confirm("Are you sure you want to delete this entry? This action cannot be undone.")) {
      return
    }
    
    try {
      await deleteEntry(id)
      setEntries((prev) => prev.filter((entry) => entry.id !== id))
    } catch (err) {
      console.error("Failed to delete entry:", err)
      alert("Failed to delete entry. Please try again.")
    }
  }

  const handleToggleEditPermission = async (id: string, currentEditable: boolean) => {
    try {
      const updatedEntry = await toggleEntryEditPermission(id, !currentEditable)
      setEntries((prev) => prev.map((entry) => entry.id === id ? updatedEntry : entry))
    } catch (err) {
      console.error("Failed to toggle edit permission:", err)
      alert("Failed to toggle edit permission. Please try again.")
    }
  }

  const handleFilterChange = (column: keyof typeof filters, value: string, checked: boolean) => {
    setFilters((prev) => ({
      ...prev,
      [column]: checked
        ? [...prev[column], value]
        : prev[column].filter((v) => v !== value),
    }))
  }

  const clearColumnFilter = (column: keyof typeof filters) => {
    setFilters((prev) => ({ ...prev, [column]: [] }))
  }

  const clearAllFilters = () => {
    setFilters({
      date: [],
      machine: [],
      color: [],
      customer: [],
      dcNo: [],
      process: [],
    })
    setSearchTerm("")
  }


  const hasActiveFilters = searchTerm || Object.values(filters).some(f => f.length > 0)

  return (
    <div className="min-h-full bg-gray-50">
      <div className="w-full py-6 px-4 md:px-6 lg:px-8 xl:px-12 2xl:px-16">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">
                Dyeing Unit Overview
              </h1>
              <p className="text-gray-500 mt-1">
                Manage and track dyeing operations
              </p>
            </div>
            <div className="flex items-center gap-3">
              <ExportPDFDialog 
                entries={filteredEntries}
                disabled={filteredEntries.length === 0}
              />
              <CreateEntryDialog onCreateEntry={handleCreateEntry} />
            </div>
          </div>

          {/* Shift Legend */}
          <div className="mb-4 flex items-center gap-6 p-3 bg-white rounded-lg border border-gray-200">
            <span className="text-sm font-medium text-gray-700">Shift Legend:</span>
            <div className="flex items-center gap-2">
              <Sun className="h-4 w-4 text-amber-600" />
              <span className="flex items-center gap-2 text-sm">
                <span className="w-8 h-4 bg-amber-50 border border-amber-200 rounded"></span>
                Day Shift (6:00 AM - 6:00 PM)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Moon className="h-4 w-4 text-blue-600" />
              <span className="flex items-center gap-2 text-sm">
                <span className="w-8 h-4 bg-blue-50 border border-blue-200 rounded"></span>
                Night Shift (6:00 PM - 6:00 AM)
              </span>
            </div>
          </div>

          {/* Search Bar */}
          <div className="flex items-center gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                type="text"
                placeholder="Search across all fields..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            {hasActiveFilters && (
              <button
                onClick={clearAllFilters}
                className="px-4 py-2 text-sm text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors"
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
            {error}
          </div>
        )}

        {/* Table */}
        <div className="bg-white rounded-lg shadow">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[110px]">
                  <div className="flex items-center gap-2">
                    Date
                    <Popover
                      onOpenChange={(open) => {
                        if (!open) {
                          setDateFilterSearch("")
                        }
                      }}
                    >
                      <PopoverTrigger asChild>
                        <button className="hover:bg-gray-100 rounded p-1">
                          <Filter className={`h-4 w-4 ${filters.date.length > 0 ? 'text-blue-600' : 'text-gray-400'}`} />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent align="start" className="w-64">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <h4 className="font-medium text-sm">Filter by Date</h4>
                            {filters.date.length > 0 && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => clearColumnFilter("date")}
                                className="h-6 px-2 text-xs"
                              >
                                Clear
                              </Button>
                            )}
                          </div>
                          {/* Date Search Field */}
                          <div className="relative">
                            <Search className="absolute left-2 top-1/2 transform -translate-y-1/2 h-3 w-3 text-gray-400" />
                            <Input
                              type="text"
                              placeholder="Search dates..."
                              value={dateFilterSearch}
                              onChange={(e) => setDateFilterSearch(e.target.value)}
                              className="pl-7 h-8 text-xs"
                            />
                          </div>
                          <div className="max-h-64 overflow-y-auto space-y-2">
                            {(() => {
                              const filteredDates = uniqueValues.date.filter((value: string) => 
                                dateFilterSearch === "" || 
                                value.toLowerCase().includes(dateFilterSearch.toLowerCase())
                              )
                              
                              if (filteredDates.length === 0) {
                                return (
                                  <div className="text-center py-4 text-sm text-gray-500">
                                    No dates found matching "{dateFilterSearch}"
                                  </div>
                                )
                              }
                              
                              // Check if all filtered dates are selected
                              const allFilteredSelected = filteredDates.every((date) => 
                                filters.date.includes(date)
                              )
                              
                              // Handle select all/deselect all
                              const handleSelectAll = (checked: boolean) => {
                                if (checked) {
                                  // Add all filtered dates that aren't already selected
                                  const datesToAdd = filteredDates.filter(
                                    (date) => !filters.date.includes(date)
                                  )
                                  setFilters((prev) => ({
                                    ...prev,
                                    date: [...prev.date, ...datesToAdd],
                                  }))
                                } else {
                                  // Remove all filtered dates from selection
                                  setFilters((prev) => ({
                                    ...prev,
                                    date: prev.date.filter((date) => !filteredDates.includes(date)),
                                  }))
                                }
                              }
                              
                              return (
                                <>
                                  {/* Select All Checkbox */}
                                  <div className="flex items-center space-x-2 pb-2 border-b border-gray-200">
                                    <Checkbox
                                      id="date-select-all"
                                      checked={allFilteredSelected}
                                      onCheckedChange={handleSelectAll}
                                    />
                                    <label
                                      htmlFor="date-select-all"
                                      className="text-sm font-medium cursor-pointer flex-1"
                                    >
                                      Select All ({filteredDates.length})
                                    </label>
                                  </div>
                                  {filteredDates.map((value: string) => (
                                    <div key={value} className="flex items-center space-x-2">
                                      <Checkbox
                                        id={`date-${value}`}
                                        checked={filters.date.includes(value)}
                                        onCheckedChange={(checked) =>
                                          handleFilterChange("date", value, checked as boolean)
                                        }
                                      />
                                      <label
                                        htmlFor={`date-${value}`}
                                        className="text-sm cursor-pointer flex-1"
                                      >
                                        {value}
                                      </label>
                                    </div>
                                  ))}
                                </>
                              )
                            })()}
                          </div>
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </TableHead>
                <TableHead>
                  <div className="flex items-center gap-2">
                    Machine
                    <Popover>
                      <PopoverTrigger asChild>
                        <button className="hover:bg-gray-100 rounded p-1">
                          <Filter className={`h-4 w-4 ${filters.machine.length > 0 ? 'text-blue-600' : 'text-gray-400'}`} />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent align="start" className="w-64">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <h4 className="font-medium text-sm">Filter by Machine</h4>
                            {filters.machine.length > 0 && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => clearColumnFilter("machine")}
                                className="h-6 px-2 text-xs"
                              >
                                Clear
                              </Button>
                            )}
                          </div>
                          <div className="max-h-64 overflow-y-auto space-y-2">
                            {uniqueValues.machine.map((value) => (
                              <div key={value} className="flex items-center space-x-2">
                                <Checkbox
                                  id={`machine-${value}`}
                                  checked={filters.machine.includes(value)}
                                  onCheckedChange={(checked) =>
                                    handleFilterChange("machine", value, checked as boolean)
                                  }
                                />
                                <label
                                  htmlFor={`machine-${value}`}
                                  className="text-sm cursor-pointer flex-1"
                                >
                                  {value}
                                </label>
                              </div>
                            ))}
                          </div>
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </TableHead>
                <TableHead>
                  <div className="flex items-center gap-2">
                    Color
                    <Popover>
                      <PopoverTrigger asChild>
                        <button className="hover:bg-gray-100 rounded p-1">
                          <Filter className={`h-4 w-4 ${filters.color.length > 0 ? 'text-blue-600' : 'text-gray-400'}`} />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent align="start" className="w-64">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <h4 className="font-medium text-sm">Filter by Color</h4>
                            {filters.color.length > 0 && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => clearColumnFilter("color")}
                                className="h-6 px-2 text-xs"
                              >
                                Clear
                              </Button>
                            )}
                          </div>
                          <div className="max-h-64 overflow-y-auto space-y-2">
                            {uniqueValues.color.map((value) => (
                              <div key={value} className="flex items-center space-x-2">
                                <Checkbox
                                  id={`color-${value}`}
                                  checked={filters.color.includes(value)}
                                  onCheckedChange={(checked) =>
                                    handleFilterChange("color", value, checked as boolean)
                                  }
                                />
                                <label
                                  htmlFor={`color-${value}`}
                                  className="text-sm cursor-pointer flex-1"
                                >
                                  {value}
                                </label>
                              </div>
                            ))}
                          </div>
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </TableHead>
                <TableHead>
                  <div className="flex items-center gap-2">
                    Customer
                    <Popover>
                      <PopoverTrigger asChild>
                        <button className="hover:bg-gray-100 rounded p-1">
                          <Filter className={`h-4 w-4 ${filters.customer.length > 0 ? 'text-blue-600' : 'text-gray-400'}`} />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent align="start" className="w-64">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <h4 className="font-medium text-sm">Filter by Customer</h4>
                            {filters.customer.length > 0 && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => clearColumnFilter("customer")}
                                className="h-6 px-2 text-xs"
                              >
                                Clear
                              </Button>
                            )}
                          </div>
                          <div className="max-h-64 overflow-y-auto space-y-2">
                            {uniqueValues.customer.map((value) => (
                              <div key={value} className="flex items-center space-x-2">
                                <Checkbox
                                  id={`customer-${value}`}
                                  checked={filters.customer.includes(value)}
                                  onCheckedChange={(checked) =>
                                    handleFilterChange("customer", value, checked as boolean)
                                  }
                                />
                                <label
                                  htmlFor={`customer-${value}`}
                                  className="text-sm cursor-pointer flex-1"
                                >
                                  {value}
                                </label>
                              </div>
                            ))}
                          </div>
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </TableHead>
                <TableHead className="w-[100px]">
                  <div className="flex items-center gap-2">
                    D.C. NO
                    <Popover>
                      <PopoverTrigger asChild>
                        <button className="hover:bg-gray-100 rounded p-1">
                          <Filter className={`h-4 w-4 ${filters.dcNo.length > 0 ? 'text-blue-600' : 'text-gray-400'}`} />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent align="start" className="w-64">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <h4 className="font-medium text-sm">Filter by D.C. NO</h4>
                            {filters.dcNo.length > 0 && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => clearColumnFilter("dcNo")}
                                className="h-6 px-2 text-xs"
                              >
                                Clear
                              </Button>
                            )}
                          </div>
                          <div className="max-h-64 overflow-y-auto space-y-2">
                            {uniqueValues.dcNo.map((value) => (
                              <div key={value} className="flex items-center space-x-2">
                                <Checkbox
                                  id={`dcNo-${value}`}
                                  checked={filters.dcNo.includes(value)}
                                  onCheckedChange={(checked) =>
                                    handleFilterChange("dcNo", value, checked as boolean)
                                  }
                                />
                                <label
                                  htmlFor={`dcNo-${value}`}
                                  className="text-sm cursor-pointer flex-1"
                                >
                                  {value}
                                </label>
                              </div>
                            ))}
                          </div>
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </TableHead>
                <TableHead className="w-[100px]">Lab Number</TableHead>
                <TableHead className="w-[100px]">Weight</TableHead>
                <TableHead className="w-[100px]">Loading Time</TableHead>
                <TableHead className="w-[110px]">Unloading Time</TableHead>
                <TableHead className="w-[100px]">Total Hours</TableHead>
                <TableHead>
                  <div className="flex items-center gap-2">
                    Process
                    <Popover>
                      <PopoverTrigger asChild>
                        <button className="hover:bg-gray-100 rounded p-1">
                          <Filter className={`h-4 w-4 ${filters.process.length > 0 ? 'text-blue-600' : 'text-gray-400'}`} />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent align="start" className="w-64">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <h4 className="font-medium text-sm">Filter by Process</h4>
                            {filters.process.length > 0 && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => clearColumnFilter("process")}
                                className="h-6 px-2 text-xs"
                              >
                                Clear
                              </Button>
                            )}
                          </div>
                          <div className="max-h-64 overflow-y-auto space-y-2">
                            {uniqueValues.process.map((value) => (
                              <div key={value} className="flex items-center space-x-2">
                                <Checkbox
                                  id={`process-${value}`}
                                  checked={filters.process.includes(value)}
                                  onCheckedChange={(checked) =>
                                    handleFilterChange("process", value, checked as boolean)
                                  }
                                />
                                <label
                                  htmlFor={`process-${value}`}
                                  className="text-sm cursor-pointer flex-1"
                                >
                                  {value}
                                </label>
                              </div>
                            ))}
                          </div>
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </TableHead>
                <TableHead>Remarks</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell
                    colSpan={12}
                    className="text-center h-32 text-muted-foreground"
                  >
                    <div className="flex items-center justify-center gap-2">
                      <Loader2 className="h-5 w-5 animate-spin" />
                      Loading entries...
                    </div>
                  </TableCell>
                </TableRow>
              ) : filteredEntries.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={12}
                    className="text-center h-32 text-muted-foreground"
                  >
                    {entries.length === 0 
                      ? "No entries found. Click \"Create Entry\" to add a new record."
                      : "No entries match your filters. Try adjusting your search or filters."}
                  </TableCell>
                </TableRow>
              ) : (
                paginatedEntries.map((entry) => {
                  const shift = getShift(entry.loadingTime)
                  const shiftColor = getShiftColor(shift)
                  return (
                  <TableRow key={entry.id} className={shiftColor}>
                    <TableCell className="font-medium">
                      {new Date(entry.date).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </TableCell>
                    <TableCell>{entry.machine}</TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-full border"
                          style={{
                            backgroundColor: entry.color.toLowerCase(),
                          }}
                        />
                        {entry.color}
                      </span>
                    </TableCell>
                    <TableCell>{entry.customer}</TableCell>
                    <TableCell>{entry.dcNo}</TableCell>
                    <TableCell>{entry.labNumber || "-"}</TableCell>
                    <TableCell>{entry.weight}</TableCell>
                    <TableCell>
                      {entry.loadingTime ? entry.loadingTime.substring(0, 5) : '-'}
                    </TableCell>
                    <TableCell>
                      {entry.unloadingTime ? entry.unloadingTime.substring(0, 5) : '-'}
                    </TableCell>
                    <TableCell>{entry.totalHours}h</TableCell>
                    <TableCell>{entry.process}</TableCell>
                    <TableCell className="max-w-[200px] truncate">
                      {entry.remarks || "-"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {/* Edit button - only show if entry is explicitly editable (true) or user is admin */}
                        {(entry.editable === true || isAdmin) && (
                          <EditEntryDialog 
                            entry={entry} 
                            onUpdateEntry={handleUpdateEntry}
                          />
                        )}
                        {/* Admin toggle edit permission button */}
                        {isAdmin && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleToggleEditPermission(entry.id, entry.editable ?? false)}
                            className="text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                            title={entry.editable === true ? "Disable editing for users" : "Enable editing for users"}
                          >
                            {entry.editable === true ? (
                              <Unlock className="h-4 w-4" />
                            ) : (
                              <Lock className="h-4 w-4" />
                            )}
                          </Button>
                        )}
                        {/* Delete button - only show if entry is explicitly editable (true) or user is admin */}
                        {(entry.editable === true || isAdmin) && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteEntry(entry.id)}
                            className="text-red-600 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination and Footer Stats */}
        <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-sm text-gray-500">
            Showing <span className="font-medium">{startIndex + 1}</span> to{" "}
            <span className="font-medium">{Math.min(endIndex, filteredEntries.length)}</span> of{" "}
            <span className="font-medium">{filteredEntries.length}</span>{" "}
            {filteredEntries.length === 1 ? "entry" : "entries"}
            {hasActiveFilters && (
              <span className="ml-2 text-blue-600">(filtered)</span>
            )}
            {filteredEntries.length !== entries.length && (
              <span className="ml-2">of <span className="font-medium">{entries.length}</span> total</span>
            )}
          </div>

          {/* Pagination Controls */}
          {filteredEntries.length > 0 && (
            <div className="flex items-center gap-4">
              {/* Items per page selector */}
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-500">Rows per page:</span>
                <Select
                  value={itemsPerPage.toString()}
                  onValueChange={(value) => {
                    setItemsPerPage(Number(value))
                    setCurrentPage(1)
                  }}
                >
                  <SelectTrigger className="w-[80px] h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10</SelectItem>
                    <SelectItem value="25">25</SelectItem>
                    <SelectItem value="50">50</SelectItem>
                    <SelectItem value="100">100</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Page navigation */}
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-500">
                  Page <span className="font-medium">{currentPage}</span> of{" "}
                  <span className="font-medium">{totalPages}</span>
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                    disabled={currentPage === 1}
                    className="h-8 w-8 p-0"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                    disabled={currentPage === totalPages}
                    className="h-8 w-8 p-0"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

