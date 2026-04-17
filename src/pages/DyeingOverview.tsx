import { useState, useEffect, useMemo } from "react"
import { ExportPDFDialog } from "@/components/ExportPDFDialog"
import { fetchEntries, deleteEntry, toggleEntryEditPermission, createEntry, updateEntry, type DyeingEntry } from "@/services/dyeingApi"
import { useAuth } from "@/contexts/AuthContext"
import { Search, Trash2, Lock, Unlock, ChevronLeft, ChevronRight, Check, X, Pencil, Plus, Clock, ChevronDown, Filter, Sun, Moon } from "lucide-react"
import LoadingSpinner from "@/components/LoadingSpinner"
import Header from "@/components/Header"
import { Checkbox } from "@/components/ui/checkbox"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { fetchConfigByType, type ConfigOption } from "@/services/config"
import { TimePicker } from "@/components/TimePicker"

function FilterPopover({
  column,
  options,
  selectedValues,
  onSelectionChange
}: {
  column: string,
  options: string[],
  selectedValues: string[],
  onSelectionChange: (values: string[]) => void
}) {
  const [open, setOpen] = useState(false);
  const [internalSearch, setInternalSearch] = useState("");

  const filteredOptions = useMemo(() => {
    if (!internalSearch) return options;
    const s = internalSearch.toLowerCase();
    return options.filter(opt => opt.toLowerCase().includes(s));
  }, [options, internalSearch]);

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      onSelectionChange(options);
    } else {
      onSelectionChange([]);
    }
  };

  const toggleOption = (opt: string) => {
    if (selectedValues.includes(opt)) {
      onSelectionChange(selectedValues.filter(v => v !== opt));
    } else {
      onSelectionChange([...selectedValues, opt]);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          className={`filter-btn ${selectedValues.length > 0 ? 'active' : ''}`}
          title={`Filter ${column}`}
          onMouseEnter={() => setOpen(true)}
          style={{zIndex:'999'}}
        >
          <Filter size={12} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-56 p-0 "
        onMouseLeave={() => setOpen(false)}
      >
        <div className="p-3 border-b bg-gray-50">
          <div className="text-xs font-bold text-gray-900 mb-2" style={{ margin: '10px' }}>Filter by {column}</div>
          <div className="relative">
            <input
              className="spreadsheet-input-compact pl-7 h-8"
              placeholder="Search values..."
              value={internalSearch}
              onChange={(e) => setInternalSearch(e.target.value)}
              autoFocus
            />
            {/* <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400" /> */}
          </div>
        </div>

        <div className="max-h-60 overflow-y-auto p-1 " >
          {/* Select All */}
          {internalSearch === "" && (
            <div className="flex items-center gap-2 p-2 hover:bg-gray-100 rounded cursor-pointer transition-colors" style={{ margin: '10px' }} onClick={() => handleSelectAll(selectedValues.length !== options.length)}>
              <Checkbox
                checked={selectedValues.length === options.length && options.length > 0}
                onCheckedChange={() => handleSelectAll(selectedValues.length !== options.length)}
              />
              <span className="text-sm font-semibold">Select All</span>
            </div>
          )}

          {filteredOptions.length === 0 ? (
            <div className="p-4 text-center text-xs text-gray-500 italic">No matches found</div>
          ) : (
            filteredOptions.map(opt => (
              <div
                key={opt}
                className="flex items-center gap-2 p-2 hover:bg-gray-100 rounded cursor-pointer transition-colors"
                onClick={() => toggleOption(opt)}
                 style={{ margin: '10px' }}
              >
                <Checkbox
                  checked={selectedValues.includes(opt)}
                  onCheckedChange={() => toggleOption(opt)}
                />
                <span className="text-sm truncate" title={opt}>{opt}</span>
              </div>
            ))
          )}
        </div>

        {selectedValues.length > 0 && (
          <div className="p-2 border-t bg-gray-50 flex justify-between items-center">
            <span className="text-[10px] text-gray-500">{selectedValues.length} selected</span>
            <button
              className="text-[10px] text-red-600 hover:underline font-medium"
              onClick={() => onSelectionChange([])}
            >
              Clear All
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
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


export function DyeingOverview() {
  const { isAdmin } = useAuth()

  const getShift = (loadingTime: string): 'day' | 'night' => {
    if (!loadingTime) return 'day'
    const hour = parseInt(loadingTime.split(':')[0])
    return hour >= 6 && hour < 18 ? 'day' : 'night'
  }

  const getShiftColorClass = (shift: 'day' | 'night'): string => {
    return shift === 'day' ? 'shift-day' : 'shift-night'
  }

  const [entries, setEntries] = useState<DyeingEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)
  const [searchTerm, setSearchTerm] = useState("")
  const [columnFilters, setColumnFilters] = useState<Record<string, string[]>>({})

  // Unique values for filters
  const uniqueValues = useMemo(() => {
    const cols = ['date', 'machine', 'color', 'customer', 'dcNo', 'process'] as const;
    const values: Record<string, string[]> = {};

    cols.forEach(col => {
      const set = new Set<string>();
      entries.forEach(e => {
        let val = "";
        if (col === 'date' && e.date) {
          val = new Date(e.date).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric"
          });
        } else {
          val = (e as any)[col]?.toString() || "";
        }
        if (val) set.add(val);
      });
      values[col] = Array.from(set).sort((a, b) => a.localeCompare(b));
    });

    return values;
  }, [entries]);


  // Inline editing states
  const [editingId, setEditingId] = useState<string | number | null>(null)
  const [editFormData, setEditFormData] = useState<Omit<DyeingEntry, "id">>({
    date: new Date().toISOString().split('T')[0],
    machine: "",
    color: "",
    customer: "",
    dcNo: "",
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

  const calculateTotalHours = (loading: string, unloading: string) => {
    if (!loading || !unloading) return ""
    const [loadHours, loadMinutes] = loading.split(":").map(Number)
    const [unloadHours, unloadMinutes] = unloading.split(":").map(Number)
    const loadingTotalMinutes = loadHours * 60 + loadMinutes
    let unloadingTotalMinutes = unloadHours * 60 + unloadMinutes
    if (unloadingTotalMinutes < loadingTotalMinutes) {
      unloadingTotalMinutes += 24 * 60
    }
    const diffMinutes = unloadingTotalMinutes - loadingTotalMinutes
    return (diffMinutes / 60).toFixed(2)
  }

  const parseProcessToSelections = (process: string): Set<string> => {
    if (!process) return new Set()
    const parts = process.split("+").map(p => p.trim())
    const selectedSet = new Set<string>()
    parts.forEach(part => {
      const matched = PROCESS_OPTIONS.find(opt => opt.toLowerCase() === part.toLowerCase())
      if (matched) selectedSet.add(matched)
    })
    return selectedSet
  }

  useEffect(() => {
    if (selectedProcessOptions.size > 0) {
      const processValue = Array.from(selectedProcessOptions).join("+")
      setEditFormData(prev => ({ ...prev, process: processValue }))
    } else {
      setEditFormData(prev => ({ ...prev, process: "" }))
    }
  }, [selectedProcessOptions])

  // Reactive Total Hours Calculation
  useEffect(() => {
    if (editingId) {
      const hours = calculateTotalHours(editFormData.loadingTime, editFormData.unloadingTime)
      if (hours !== editFormData.totalHours) {
        setEditFormData(prev => ({ ...prev, totalHours: hours }))
      }
    }
  }, [editFormData.loadingTime, editFormData.unloadingTime, editingId])

  const handleStartEdit = (entry: DyeingEntry) => {
    setEditingId(entry.id)
    setEditFormData({
      date: entry.date,
      machine: entry.machine,
      color: entry.color,
      customer: entry.customer,
      dcNo: entry.dcNo,
      weight: entry.weight,
      loadingTime: entry.loadingTime,
      unloadingTime: entry.unloadingTime,
      totalHours: entry.totalHours,
      process: entry.process,
      remarks: entry.remarks,
      labNumber: entry.labNumber
    })
    setSelectedProcessOptions(parseProcessToSelections(entry.process))
  }

  const handleStartCreate = () => {
    setEditingId('new')
    setEditFormData({
      date: new Date().toISOString().split('T')[0],
      machine: "",
      color: "",
      customer: "",
      dcNo: "",
      weight: "",
      loadingTime: "",
      unloadingTime: "",
      totalHours: "",
      process: "",
      remarks: "",
      labNumber: ""
    })
    setSelectedProcessOptions(new Set())
  }

  const handleCancelEdit = () => {
    setEditingId(null)
  }

  const handleSaveInline = async () => {
    if (!editFormData.machine || !editFormData.customer) {
      alert("Please fill in required fields (Machine, Customer)")
      return
    }

    try {
      if (editingId === 'new') {
        await createEntry(editFormData)
      } else if (editingId) {
        await updateEntry(editingId, editFormData)
      }
      setEditingId(null)
      loadEntries()
    } catch (err) {
      alert("Failed to save entry")
    }
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target
    setEditFormData(prev => ({ ...prev, [name]: value }))
  }

  const handleProcessOptionToggle = (option: string) => {
    setSelectedProcessOptions(prev => {
      const next = new Set(prev)
      if (next.has(option)) next.delete(option)
      else next.add(option)
      return next
    })
  }


  const loadEntries = async () => {
    try {
      setLoading(true)
      const data = await fetchEntries()
      setEntries(data)
      setError(null)
    } catch (err) {
      setError("Failed to load entries")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadEntries()
  }, [])

  // Reset to first page when filters or search change
  useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm, columnFilters])


  const handleToggleEditPermission = async (id: string | number, currentStatus: boolean) => {
    try {
      await toggleEntryEditPermission(id, !currentStatus)
      loadEntries()
    } catch (err) {
      alert("Failed to update permission")
    }
  }

  const handleDeleteEntry = async (id: string | number) => {
    if (!confirm("Are you sure you want to delete this entry?")) return
    try {
      await deleteEntry(id)
      loadEntries()
    } catch (err) {
      alert("Failed to delete entry")
    }
  }

  const filteredEntries = useMemo(() => {
    let result = entries;

    // Global Search
    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      result = result.filter(e =>
        e.machine?.toLowerCase().includes(search) ||
        e.customer?.toLowerCase().includes(search) ||
        e.color?.toLowerCase().includes(search) ||
        e.dcNo?.toLowerCase().includes(search) ||
        e.process?.toLowerCase().includes(search) ||
        e.remarks?.toLowerCase().includes(search)
      );
    }

    // Column Filters
    Object.entries(columnFilters).forEach(([column, values]) => {
      if (!values || values.length === 0) return;

      result = result.filter(e => {
        let fieldVal = "";

        if (column === 'date' && e.date) {
          fieldVal = new Date(e.date).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric"
          });
        } else {
          fieldVal = (e as any)[column]?.toString() || "";
        }

        return values.includes(fieldVal);
      });
    });


    return result;
  }, [entries, searchTerm, columnFilters])

  const totalPages = Math.ceil(filteredEntries.length / itemsPerPage)
  const paginatedEntries = filteredEntries.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  )

  if (loading) return <div className="flex h-64 items-center justify-center"><LoadingSpinner /></div>
  if (error) return <div className="p-8 text-center text-red-600">{error}</div>

  return (
    <div className="w-full pb-10">
      <Header
        title="Ganapathy Process"
        breadcrumbs={[{ label: 'Dyeing' }, { label: 'Entries', active: true }]}
        showSearch={false}
      />
      <div className="page-content fixed-page-container">
        <div className="flex justify-between items-start mb-6 flex-shrink-0">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Dyeing Unit Overview</h1>
            <p className="text-sm text-gray-500">Manage and track dyeing operations</p>
          </div>
          <div className="flex gap-3">
            <ExportPDFDialog entries={filteredEntries} />
            <button className="btn btn-primary" onClick={handleStartCreate} disabled={editingId !== null}>
              <Plus size={16} /> Create Entry
            </button>
          </div>
        </div>

        <div className="shift-legend-bar flex-shrink-0">
          <span className="font-semibold text-gray-700">Shift Legend:</span>
          <div className="legend-item">
            <Sun size={14} className="text-orange-500" />
            <div className="legend-swatch day"></div>
            <span>Day Shift (6:00 AM - 6:00 PM)</span>
          </div>
          <div className="legend-item">
            <Moon size={14} className="text-blue-500" />
            <div className="legend-swatch night"></div>
            <span>Night Shift (6:00 PM - 6:00 AM)</span>
          </div>
        </div>

        <div className="search-bar-full">
          <Search className="search-icon" size={18} />
          <input
            type="text"
            placeholder="Search across all fields..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="spreadsheet-wrapper flex-1">
          <table className="data-table">
            <thead>
              <tr className="spreadsheet-table-row">
                <th>
                  <div className="flex items-center justify-between gap-1 w-full">
                    Date <FilterPopover
                      column="date"
                      options={uniqueValues.date || []}
                      selectedValues={columnFilters.date || []}
                      onSelectionChange={(v) => setColumnFilters(prev => ({ ...prev, date: v }))}
                    />
                  </div>
                </th>
                <th>
                  <div className="flex items-center justify-between gap-1 w-full">
                    Machine <FilterPopover
                      column="machine"
                      options={uniqueValues.machine || []}
                      selectedValues={columnFilters.machine || []}
                      onSelectionChange={(v) => setColumnFilters(prev => ({ ...prev, machine: v }))}
                    />
                  </div>
                </th>
                <th>
                  <div className="flex items-center justify-between gap-1 w-full">
                    Color <FilterPopover
                      column="color"
                      options={uniqueValues.color || []}
                      selectedValues={columnFilters.color || []}
                      onSelectionChange={(v) => setColumnFilters(prev => ({ ...prev, color: v }))}
                    />
                  </div>
                </th>
                <th>
                  <div className="flex items-center justify-between gap-1 w-full">
                    Customer <FilterPopover
                      column="customer"
                      options={uniqueValues.customer || []}
                      selectedValues={columnFilters.customer || []}
                      onSelectionChange={(v) => setColumnFilters(prev => ({ ...prev, customer: v }))}
                    />
                  </div>
                </th>
                <th>
                  <div className="flex items-center justify-between gap-1 w-full">
                    D.C. NO <FilterPopover
                      column="dcNo"
                      options={uniqueValues.dcNo || []}
                      selectedValues={columnFilters.dcNo || []}
                      onSelectionChange={(v) => setColumnFilters(prev => ({ ...prev, dcNo: v }))}
                    />
                  </div>
                </th>
                <th>Weight (kg)</th>
                <th>Loading</th>
                <th>Unloading</th>
                <th>Total Hours</th>
                <th>
                  <div className="flex items-center justify-between gap-1 w-full">
                    Process <FilterPopover
                      column="process"
                      options={uniqueValues.process || []}
                      selectedValues={columnFilters.process || []}
                      onSelectionChange={(v) => setColumnFilters(prev => ({ ...prev, process: v }))}
                    />
                  </div>
                </th>
                <th>Remarks</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {editingId === 'new' && (
                <tr className="spreadsheet-table-row bg-blue-50/50">
                  <td>
                    <input name="date" type="date" className="spreadsheet-cell-input w-full" value={editFormData.date} onChange={handleInputChange} />
                  </td>
                  <td>
                    <Popover>
                      <PopoverTrigger asChild>
                        <button className="spreadsheet-cell-input w-full text-left flex justify-between items-center group">
                          <span className={!editFormData.machine ? "text-gray-400" : ""}>
                            {editFormData.machine || "Select Machine"}
                          </span>
                          <ChevronDown size={14} className="text-gray-400 group-hover:text-blue-500 transition-colors" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[200px] p-0" align="start">
                        <div className="p-2 border-b bg-gray-50/50">
                          <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 px-1">Machine Selection</div>
                        </div>
                        <div className="max-h-64 overflow-y-auto process-dropdown-scrollable p-1">
                          {machineOptions.length === 0 ? (
                            <div className="p-4 text-center text-xs text-gray-400 italic">No machines configured</div>
                          ) : (
                            machineOptions.map(m => (
                              <div
                                key={m.id}
                                className={`popover-item text-sm ${editFormData.machine === m.optionValue ? 'active bg-blue-50 text-blue-700' : ''}`}
                                onClick={() => setEditFormData(prev => ({ ...prev, machine: m.optionValue }))}
                              >
                                {m.optionValue}
                                {editFormData.machine === m.optionValue && <Check size={14} className="ml-auto" />}
                              </div>
                            ))
                          )}
                        </div>
                      </PopoverContent>
                    </Popover>
                  </td>
                  <td>
                    <input name="color" className="spreadsheet-cell-input w-full" placeholder="Color" value={editFormData.color} onChange={handleInputChange} />
                  </td>
                  <td>
                    <Popover>
                      <PopoverTrigger asChild>
                        <button className="spreadsheet-cell-input w-full text-left flex justify-between items-center group">
                          <span className={!editFormData.customer ? "text-gray-400" : ""}>
                            {editFormData.customer || "Select Customer"}
                          </span>
                          <ChevronDown size={14} className="text-gray-400 group-hover:text-blue-500 transition-colors" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[240px] p-0" align="start">
                        <div className="p-2 border-b bg-gray-50/50">
                          <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 px-1">Customer Selection</div>
                        </div>
                        <div className="max-h-64 overflow-y-auto process-dropdown-scrollable p-1">
                          {customerOptions.length === 0 ? (
                            <div className="p-4 text-center text-xs text-gray-400 italic">No customers configured</div>
                          ) : (
                            customerOptions.map(c => (
                              <div
                                key={c.id}
                                className={`popover-item text-sm ${editFormData.customer === c.optionValue ? 'active bg-blue-50 text-blue-700' : ''}`}
                                onClick={() => setEditFormData(prev => ({ ...prev, customer: c.optionValue }))}
                              >
                                {c.optionValue}
                                {editFormData.customer === c.optionValue && <Check size={14} className="ml-auto" />}
                              </div>
                            ))
                          )}
                        </div>
                      </PopoverContent>
                    </Popover>
                  </td>
                  <td>
                    <input name="dcNo" className="spreadsheet-cell-input w-24" placeholder="DC No" value={editFormData.dcNo} onChange={handleInputChange} />
                  </td>
                  <td>
                    <input name="weight" type="number" className="spreadsheet-cell-input w-20" placeholder="kg" value={editFormData.weight} onChange={handleInputChange} />
                  </td>
                  <td>
                    <TimePicker
                      value={editFormData.loadingTime}
                      onChange={(val) => setEditFormData(prev => ({ ...prev, loadingTime: val }))}
                      placeholder="Load"
                      className="spreadsheet-cell-input w-28"
                    />
                  </td>
                  <td>
                    <TimePicker
                      value={editFormData.unloadingTime}
                      onChange={(val) => setEditFormData(prev => ({ ...prev, unloadingTime: val }))}
                      placeholder="Unload"
                      className="spreadsheet-cell-input w-28"
                    />
                  </td>
                  <td className="spreadsheet-cell-input text-xs font-semibold flex items-center">{editFormData.totalHours || "0.00"}h</td>
                  <td>
                    <Popover>
                      <PopoverTrigger asChild>
                        <button className="spreadsheet-cell-input w-full text-left truncate">
                          {selectedProcessOptions.size > 0 ? `${selectedProcessOptions.size} selected` : "Process"}
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-64 p-2">
                        <div className="grid grid-cols-1 gap-1 max-h-64 overflow-y-auto process-dropdown-scrollable">
                          {PROCESS_OPTIONS.map(opt => (
                            <div key={opt} className="flex items-center gap-2 popover-item">
                              <Checkbox id={`proc-new-${opt}`} checked={selectedProcessOptions.has(opt)} onCheckedChange={() => handleProcessOptionToggle(opt)} />
                              <label htmlFor={`proc-new-${opt}`} className="text-sm cursor-pointer flex-1">{opt}</label>
                            </div>
                          ))}
                        </div>
                      </PopoverContent>
                    </Popover>
                  </td>
                  <td>
                    <input name="remarks" className="spreadsheet-cell-input w-full" placeholder="Remarks" value={editFormData.remarks} onChange={handleInputChange} />
                  </td>
                  <td className="text-right">
                    <div className="flex justify-end gap-1">
                      <button className="btn btn-sm btn-primary p-1" onClick={handleSaveInline} title="Save"><Check size={14} /></button>
                      <button className="btn btn-sm btn-secondary p-1" onClick={handleCancelEdit} title="Cancel"><X size={14} /></button>
                    </div>
                  </td>
                </tr>
              )}
              {paginatedEntries.length === 0 && editingId !== 'new' ? (
                <tr>
                  <td colSpan={12} className="text-center py-10 text-gray-400">No entries found</td>
                </tr>
              ) : (
                paginatedEntries.map(entry => {
                  const shift = getShift(entry.loadingTime)
                  const isEditing = editingId === entry.id

                  if (isEditing) {
                    return (
                      <tr key={entry.id} className="spreadsheet-table-row bg-blue-50/50">
                        <td>
                          <input name="date" type="date" className="spreadsheet-cell-input w-full" value={editFormData.date} onChange={handleInputChange} />
                        </td>
                        <td>
                          <Popover>
                            <PopoverTrigger asChild>
                              <button className="spreadsheet-cell-input w-full text-left">
                                {editFormData.machine || "Machine"}
                              </button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[180px] p-2">
                              <div className="max-h-64 overflow-y-auto process-dropdown-scrollable">
                                {machineOptions.map(m => (
                                  <div
                                    key={m.id}
                                    className="popover-item text-sm"
                                    onClick={() => setEditFormData(prev => ({ ...prev, machine: m.optionValue }))}
                                  >
                                    {m.optionValue}
                                  </div>
                                ))}
                              </div>
                            </PopoverContent>
                          </Popover>
                        </td>
                        <td>
                          <input name="color" className="spreadsheet-cell-input w-full" value={editFormData.color} onChange={handleInputChange} />
                        </td>
                        <td>
                          <Popover>
                            <PopoverTrigger asChild>
                              <button className="spreadsheet-cell-input w-full text-left">
                                {editFormData.customer || "Customer"}
                              </button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[240px] p-2">
                              <div className="max-h-64 overflow-y-auto process-dropdown-scrollable">
                                {customerOptions.map(c => (
                                  <div
                                    key={c.id}
                                    className="popover-item text-sm"
                                    onClick={() => setEditFormData(prev => ({ ...prev, customer: c.optionValue }))}
                                  >
                                    {c.optionValue}
                                  </div>
                                ))}
                              </div>
                            </PopoverContent>
                          </Popover>
                        </td>
                        <td>
                          <input name="dcNo" className="spreadsheet-cell-input w-24" value={editFormData.dcNo} onChange={handleInputChange} />
                        </td>
                        <td>
                          <input name="weight" type="number" className="spreadsheet-cell-input w-20" value={editFormData.weight} onChange={handleInputChange} />
                        </td>
                        <td>
                          <TimePicker
                            value={editFormData.loadingTime}
                            onChange={(val) => setEditFormData(prev => ({ ...prev, loadingTime: val }))}
                            placeholder="Load"
                            className="spreadsheet-cell-input w-28"
                          />
                        </td>
                        <td>
                          <TimePicker
                            value={editFormData.unloadingTime}
                            onChange={(val) => setEditFormData(prev => ({ ...prev, unloadingTime: val }))}
                            placeholder="Unload"
                            className="spreadsheet-cell-input w-28"
                          />
                        </td>
                        <td className="spreadsheet-cell-input text-xs font-semibold flex items-center">{editFormData.totalHours || "0.00"}h</td>
                        <td>
                          <Popover>
                            <PopoverTrigger asChild>
                              <button className="spreadsheet-cell-input w-full text-left truncate">
                                {selectedProcessOptions.size > 0 ? `${selectedProcessOptions.size} selected` : "Process"}
                              </button>
                            </PopoverTrigger>
                            <PopoverContent className="w-64 p-2">
                              <div className="grid grid-cols-1 gap-1 max-h-64 overflow-y-auto process-dropdown-scrollable">
                                {PROCESS_OPTIONS.map(opt => (
                                  <div key={opt} className="flex items-center gap-2 popover-item">
                                    <Checkbox id={`proc-edit-${opt}`} checked={selectedProcessOptions.has(opt)} onCheckedChange={() => handleProcessOptionToggle(opt)} />
                                    <label htmlFor={`proc-edit-${opt}`} className="text-sm cursor-pointer flex-1">{opt}</label>
                                  </div>
                                ))}
                              </div>
                            </PopoverContent>
                          </Popover>
                        </td>
                        <td>
                          <input name="remarks" className="spreadsheet-input-compact w-full" value={editFormData.remarks} onChange={handleInputChange} />
                        </td>
                        <td className="text-right">
                          <div className="flex justify-end gap-1">
                            <button className="btn btn-sm btn-primary p-1" onClick={handleSaveInline} title="Save"><Check size={14} /></button>
                            <button className="btn btn-sm btn-secondary p-1" onClick={handleCancelEdit} title="Cancel"><X size={14} /></button>
                          </div>
                        </td>
                      </tr>
                    )
                  }

                  return (
                    <tr key={entry.id} className={getShiftColorClass(shift)}>
                      <td className="font-medium">
                        {new Date(entry.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      </td>
                      <td>{entry.machine}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full border border-gray-200" style={{ background: (entry.color || '').toLowerCase() }}></div>
                          {entry.color}
                        </div>
                      </td>
                      <td>{entry.customer}</td>
                      <td>{entry.dcNo}</td>
                      <td>{entry.weight}</td>
                      <td>{entry.loadingTime?.substring(0, 5)}</td>
                      <td>{entry.unloadingTime?.substring(0, 5)}</td>
                      <td>{entry.totalHours}h</td>
                      <td>{entry.process}</td>
                      <td className="text-gray-500 text-xs italic">{entry.remarks || '-'}</td>
                      <td className="text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            className="action-btn"
                            onClick={() => handleStartEdit(entry)}
                            title="Edit Entry"
                            disabled={editingId !== null}
                          >
                            <Pencil size={14} />
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                className="action-btn"
                                onClick={() => handleToggleEditPermission(entry.id, entry.editable ?? false)}
                                title={entry.editable ? "Lock entry" : "Unlock entry"}
                                style={{ color: entry.editable ? '#c62828' : '#2e7d32' }}
                              >
                                {entry.editable ? <Lock size={14} /> : <Unlock size={14} />}
                              </button>
                              <button
                                className="action-btn"
                                onClick={() => handleDeleteEntry(entry.id)}
                                title="Delete entry"
                                style={{ color: '#ef4444' }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="pagination-container" style={{ marginTop: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="text-sm text-gray-500">
              Showing {((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, filteredEntries.length)} of {filteredEntries.length} entries
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-500">Rows per page:</span>
                <select
                  className="form-select"
                  style={{ width: '70px', padding: '4px' }}
                  value={itemsPerPage}
                  onChange={(e) => {
                    setItemsPerPage(Number(e.target.value))
                    setCurrentPage(1)
                  }}
                >
                  {[10, 25, 50, 100].map(v => <option key={v} value={v}>{v}</option>)}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <button
                  className="btn btn-sm"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage(p => p - 1)}
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="text-sm font-medium">Page {currentPage} of {totalPages}</span>
                <button
                  className="btn btn-sm"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage(p => p + 1)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
