import { useState, useEffect, useMemo } from "react"
import {
  BarChart3,
  PieChart as PieChartIcon,
  Calendar,
  Sun,
  Moon,
  Weight,
} from "lucide-react"
import { 
  PieChart, 
  Pie, 
  Cell, 
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer, 
  Legend, 
  Tooltip
} from "recharts"
import { 
  fetchDailyWeight, 
  fetchWeeklyWeight,
  fetchProcessDistribution,
  fetchCustomerDistribution,
  fetchMachineUtilization,
  fetchShiftDistribution,
  type ProcessDistribution,
  type CustomerDistribution,
  type MachineUtilization,
  type ShiftDistribution
} from "@/services/analytics"
import { fetchEntries, type DyeingEntry } from "@/services/api"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { API_BASE_URL } from "@/lib/constants"

// Color palette for pie chart
const getPieColorForIndex = (index: number): string => {
  const colors = [
    '#3b82f6', // blue
    '#10b981', // green
    '#a855f7', // purple
    '#f97316', // orange
    '#ec4899', // pink
    '#6366f1', // indigo
    '#14b8a6', // teal
    '#ef4444', // red
    '#f59e0b', // amber
    '#8b5cf6', // violet
  ];
  return colors[index % colors.length];
}

// Custom Legend Content Component with strikethrough for hidden items
const CustomLegendContent = ({ 
  payload, 
  hiddenItems, 
  onItemClick
}: { 
  payload?: Array<{ value: string; color: string; dataKey?: string }>
  hiddenItems: Set<string>
  onItemClick: (name: string) => void
}) => {
  if (!payload || payload.length === 0) return null

  return (
    <div 
      style={{ 
        fontSize: '12px',
        display: 'flex',
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: '12px',
        justifyContent: 'center',
        alignItems: 'flex-end',
        width: '100%',
        boxSizing: 'border-box'
      }}
    >
      {payload.map((entry, index) => {
        const name = entry.value || entry.dataKey || ''
        const isHidden = hiddenItems.has(name)
        return (
          <div
            key={`legend-${index}`}
            onClick={() => onItemClick(name)}
            style={{
              cursor: 'pointer',
              textDecoration: isHidden ? 'line-through' : 'none',
              opacity: isHidden ? 0.5 : 1,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              whiteSpace: 'nowrap'
            }}
          >
            <div
              style={{
                width: '12px',
                height: '12px',
                backgroundColor: entry.color,
                borderRadius: '2px',
                flexShrink: 0
              }}
            />
            <span>{name}</span>
          </div>
        )
      })}
    </div>
  )
}

// Map color names to hex color values
const getColorHex = (colorName: string): string => {
  if (!colorName) return '#8884d8'; // default gray
  
  const colorMap: Record<string, string> = {
    // Basic colors
    'red': '#ef4444',
    'green': '#10b981',
    'blue': '#3b82f6',
    'yellow': '#fbbf24',
    'orange': '#f97316',
    'purple': '#a855f7',
    'pink': '#ec4899',
    'brown': '#92400e',
    'black': '#1f2937',
    'white': '#f3f4f6',
    'gray': '#6b7280',
    'grey': '#6b7280',
    
    // Extended colors
    'navy': '#1e3a8a',
    'maroon': '#991b1b',
    'olive': '#65a30d',
    'lime': '#84cc16',
    'aqua': '#06b6d4',
    'cyan': '#06b6d4',
    'teal': '#14b8a6',
    'indigo': '#6366f1',
    'violet': '#8b5cf6',
    'magenta': '#d946ef',
    'coral': '#fb7185',
    'salmon': '#fda4af',
    'gold': '#fbbf24',
    'silver': '#9ca3af',
    'beige': '#f5f5dc',
    'tan': '#d2b48c',
    'khaki': '#c3b091',
    'turquoise': '#14b8a6',
    'lavender': '#c4b5fd',
    'plum': '#a855f7',
    'peach': '#fecaca',
    'mint': '#6ee7b7',
    'cream': '#fef3c7',
    'ivory': '#fffbeb',
    'charcoal': '#374151',
    'burgundy': '#7f1d1d',
    'emerald': '#10b981',
    'sapphire': '#2563eb',
    'ruby': '#dc2626',
    'amber': '#f59e0b',
  };
  
  // Normalize color name (lowercase, trim)
  const normalized = colorName.toLowerCase().trim();
  
  // Check exact match first
  if (colorMap[normalized]) {
    return colorMap[normalized];
  }
  
  // Check if color name contains any of the mapped colors
  for (const [key, value] of Object.entries(colorMap)) {
    if (normalized.includes(key)) {
      return value;
    }
  }
  
  // If no match found, try to parse as hex color
  if (normalized.startsWith('#') && normalized.length === 7) {
    return normalized;
  }
  
  // Default fallback - use a hash of the color name to generate a consistent color
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = normalized.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash % 360);
  return `hsl(${hue}, 70%, 50%)`;
}

export function Dashboard() {
  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().split('T')[0]
  )
  const [weekStartDate, setWeekStartDate] = useState(
    new Date(new Date().setDate(new Date().getDate() - new Date().getDay())).toISOString().split('T')[0]
  )
  
  const [weightStats, setWeightStats] = useState({
    dayShift: 0,
    nightShift: 0,
    dailyTotal: 0,
    weeklyTotal: 0,
  })
  
  const [processDistribution, setProcessDistribution] = useState<ProcessDistribution[]>([])
  const [customerDistribution, setCustomerDistribution] = useState<CustomerDistribution[]>([])
  const [machineUtilization, setMachineUtilization] = useState<MachineUtilization[]>([])
  const [shiftDistribution, setShiftDistribution] = useState<ShiftDistribution | null>(null)
  const [entries, setEntries] = useState<DyeingEntry[]>([])
  const [selectedYear, setSelectedYear] = useState<string>('')
  const [selectedMonth, setSelectedMonth] = useState<string>('')
  const [availableMonths, setAvailableMonths] = useState<string[]>([])
  const [availableYears, setAvailableYears] = useState<string[]>([])
  const [availableMonthsForYear, setAvailableMonthsForYear] = useState<string[]>([])
  
  const [loading, setLoading] = useState(false)
  const [chartsLoading, setChartsLoading] = useState(false)
  const [shiftLoading, setShiftLoading] = useState(false)
  
  // Chart view modes: 'percentage' or 'weight'
  const [shiftViewMode, setShiftViewMode] = useState<'percentage' | 'weight'>('percentage')
  const [processViewMode, setProcessViewMode] = useState<'percentage' | 'weight'>('percentage')
  const [customerViewMode, setCustomerViewMode] = useState<'percentage' | 'weight'>('percentage')
  
  // Track hidden items for each chart
  const [hiddenProcessItems, setHiddenProcessItems] = useState<Set<string>>(new Set())
  const [hiddenCustomerItems, setHiddenCustomerItems] = useState<Set<string>>(new Set())
  const [hiddenShiftItems, setHiddenShiftItems] = useState<Set<string>>(new Set())
  
  // Customer color distribution chart state
  const [selectedCustomerForColorChart, setSelectedCustomerForColorChart] = useState<string>('')

  useEffect(() => {
    loadWeightStats()
    loadShiftDistribution()
  }, [selectedDate, weekStartDate])

  useEffect(() => {
    loadAvailableMonths()
    loadChartData()
  }, [])

  useEffect(() => {
    loadChartData()
  }, [selectedYear, selectedMonth])

  // Memoized calculation of shift weights - only recalculates when entries or selectedDate changes
  const shiftWeights = useMemo(() => {
    if (!entries.length || !shiftDistribution) return { dayShift: 0, nightShift: 0 }
    
    // Filter entries for the selected date
    const dateEntries = entries.filter(entry => {
      const entryDate = entry.date ? entry.date.split('T')[0] : ''
      return entryDate === selectedDate
    })
    
    const dayShiftEntries = dateEntries.filter(entry => {
      if (!entry.loadingTime) return false
      const hour = parseInt(entry.loadingTime.split(':')[0])
      return hour >= 6 && hour < 18
    })
    
    const nightShiftEntries = dateEntries.filter(entry => {
      if (!entry.loadingTime) return false
      const hour = parseInt(entry.loadingTime.split(':')[0])
      return !(hour >= 6 && hour < 18)
    })
    
    const dayShiftWeight = dayShiftEntries.reduce((sum, entry) => {
      const weightNum = parseFloat(entry.weight.toString().replace(/[^0-9.]/g, '')) || 0
      return sum + weightNum
    }, 0)
    
    const nightShiftWeight = nightShiftEntries.reduce((sum, entry) => {
      const weightNum = parseFloat(entry.weight.toString().replace(/[^0-9.]/g, '')) || 0
      return sum + weightNum
    }, 0)
    
    return { dayShift: dayShiftWeight, nightShift: nightShiftWeight }
  }, [entries, selectedDate, shiftDistribution])

  // Memoized calculation of customer weights - only recalculates when entries changes
  const customerWeights = useMemo(() => {
    if (!entries.length) return {}
    
    const weights: Record<string, number> = {}
    
    entries.forEach(entry => {
      if (!entry.customer || !entry.weight) return
      
      const weightNum = parseFloat(entry.weight.toString().replace(/[^0-9.]/g, '')) || 0
      if (!weights[entry.customer]) {
        weights[entry.customer] = 0
      }
      weights[entry.customer] += weightNum
    })
    
    return weights
  }, [entries])

  // Memoized shift chart data for legend (all items with colors)
  const shiftChartDataForLegend = useMemo(() => {
    if (!shiftDistribution) return []
    
    const totalWeight = shiftWeights.dayShift + shiftWeights.nightShift
    const dayShiftPercentage = totalWeight > 0 ? Math.round((shiftWeights.dayShift / totalWeight) * 100) : 0
    const nightShiftPercentage = totalWeight > 0 ? Math.round((shiftWeights.nightShift / totalWeight) * 100) : 0
    
    return [
      {
        name: 'Day Shift',
        value: shiftViewMode === 'percentage' ? shiftDistribution.dayShift.count : shiftWeights.dayShift,
        percentage: shiftDistribution.dayShift.percentage,
        weight: shiftWeights.dayShift,
        weightPercentage: dayShiftPercentage,
        color: '#f59e0b', // Amber for Day Shift
      },
      {
        name: 'Night Shift',
        value: shiftViewMode === 'percentage' ? shiftDistribution.nightShift.count : shiftWeights.nightShift,
        percentage: shiftDistribution.nightShift.percentage,
        weight: shiftWeights.nightShift,
        weightPercentage: nightShiftPercentage,
        color: '#3b82f6', // Blue for Night Shift
      }
    ]
  }, [shiftViewMode, shiftDistribution, shiftWeights])

  // Memoized shift chart data - filtered to exclude hidden items
  const shiftChartData = useMemo(() => {
    const visibleData = shiftChartDataForLegend.filter(item => !hiddenShiftItems.has(item.name))
    if (visibleData.length === 0) return []
    
    // Recalculate percentages based on visible data
    const totalValue = visibleData.reduce((sum, item) => sum + item.value, 0)
    return visibleData.map(item => ({
      ...item,
      percentage: totalValue > 0 ? Math.round((item.value / totalValue) * 100) : 0
    }))
  }, [shiftChartDataForLegend, hiddenShiftItems])

  // Memoized process chart data for legend (all items with colors)
  const processChartDataForLegend = useMemo(() => {
    if (!processDistribution.length) return []
    
    const totalWeight = processDistribution.reduce((sum, p) => sum + p.totalWeight, 0)
    const totalCount = processDistribution.reduce((sum, p) => sum + p.count, 0)
    
    return processDistribution.map((item, index) => {
      const weightPercentage = totalWeight > 0 ? Math.round((item.totalWeight / totalWeight) * 100) : 0
      const countPercentage = totalCount > 0 ? Math.round((item.count / totalCount) * 100) : 0
      return {
        name: item.process,
        value: processViewMode === 'percentage' ? item.count : item.totalWeight,
        percentage: processViewMode === 'percentage' ? countPercentage : weightPercentage,
        weight: item.totalWeight,
        weightPercentage: weightPercentage,
        color: getPieColorForIndex(index),
      }
    })
  }, [processViewMode, processDistribution])

  // Memoized process chart data - filtered to exclude hidden items
  const processChartData = useMemo(() => {
    const visibleData = processChartDataForLegend.filter(item => !hiddenProcessItems.has(item.name))
    if (visibleData.length === 0) return []
    
    // Recalculate percentages based on visible data
    const totalValue = visibleData.reduce((sum, item) => sum + item.value, 0)
    return visibleData.map(item => ({
      ...item,
      percentage: totalValue > 0 ? Math.round((item.value / totalValue) * 100) : 0
    }))
  }, [processChartDataForLegend, hiddenProcessItems])

  // Memoized customer chart data for legend (all items with colors)
  const customerChartDataForLegend = useMemo(() => {
    if (!customerDistribution.length) return []
    
    const totalWeight = Object.values(customerWeights).reduce((sum, w) => sum + w, 0)
    const totalCount = customerDistribution.reduce((sum, c) => sum + c.count, 0)
    
    return customerDistribution.map((item, index) => {
      const weight = customerWeights[item.customer] || 0
      const weightPercentage = totalWeight > 0 ? Math.round((weight / totalWeight) * 100) : 0
      const countPercentage = totalCount > 0 ? Math.round((item.count / totalCount) * 100) : 0
      return {
        name: item.customer,
        value: customerViewMode === 'percentage' ? item.count : weight,
        percentage: customerViewMode === 'percentage' ? countPercentage : weightPercentage,
        weight: weight,
        weightPercentage: weightPercentage,
        color: getPieColorForIndex(index),
      }
    })
  }, [customerViewMode, customerDistribution, customerWeights])

  // Memoized customer chart data - filtered to exclude hidden items
  const customerChartData = useMemo(() => {
    const visibleData = customerChartDataForLegend.filter(item => !hiddenCustomerItems.has(item.name))
    if (visibleData.length === 0) return []
    
    // Recalculate percentages based on visible data
    const totalValue = visibleData.reduce((sum, item) => sum + item.value, 0)
    return visibleData.map(item => ({
      ...item,
      percentage: totalValue > 0 ? Math.round((item.value / totalValue) * 100) : 0
    }))
  }, [customerChartDataForLegend, hiddenCustomerItems])

  const loadWeightStats = async () => {
    try {
      setLoading(true)
      
      // Fetch daily weight stats
      const dailyData = await fetchDailyWeight(selectedDate)
      
      // Fetch weekly weight stats
      const weeklyData = await fetchWeeklyWeight(weekStartDate)
      
      setWeightStats({
        dayShift: parseFloat((dailyData.dayShiftWeight || 0).toFixed(2)),
        nightShift: parseFloat((dailyData.nightShiftWeight || 0).toFixed(2)),
        dailyTotal: parseFloat((dailyData.totalWeight || 0).toFixed(2)),
        weeklyTotal: parseFloat((weeklyData.totalWeight || 0).toFixed(2)),
      })
    } catch (error) {
      console.error('Error loading weight stats:', error)
    } finally {
      setLoading(false)
    }
  }

  const loadAvailableMonths = async () => {
    try {
      // Fetch all entries to get available months
      const response = await fetch(`${API_BASE_URL}/entries`)
      const result = await response.json()
      
      if (result.success && result.data) {
        const months = new Set<string>()
        const years = new Set<string>()
        result.data.forEach((entry: any) => {
          if (entry.date) {
            const month = entry.date.substring(0, 7) // Extract YYYY-MM
            const year = entry.date.substring(0, 4) // Extract YYYY
            months.add(month)
            years.add(year)
          }
        })
        const sortedMonths = Array.from(months).sort().reverse()
        const sortedYears = Array.from(years).sort().reverse()
        setAvailableMonths(sortedMonths)
        setAvailableYears(sortedYears)
        
        // Set default to current year/month if available
        if (sortedYears.length > 0 && !selectedYear) {
          const currentYear = new Date().getFullYear().toString()
          if (sortedYears.includes(currentYear)) {
            setSelectedYear(currentYear)
          } else {
            setSelectedYear(sortedYears[0])
          }
        }
      }
    } catch (error) {
      console.error('Error loading available months:', error)
    }
  }

  // Update available months when year changes
  useEffect(() => {
    if (selectedYear) {
      const monthsForYear = availableMonths
        .filter(month => month.startsWith(selectedYear))
        .map(month => month.substring(5, 7)) // Extract MM
        .sort((a, b) => parseInt(b) - parseInt(a)) // Sort descending
      setAvailableMonthsForYear(monthsForYear)
      
      // Reset month selection if current month is not available for selected year
      setSelectedMonth(prevMonth => {
        if (prevMonth && !monthsForYear.includes(prevMonth)) {
          return monthsForYear.length > 0 ? monthsForYear[0] : ''
        } else if (!prevMonth && monthsForYear.length > 0) {
          return monthsForYear[0]
        }
        return prevMonth
      })
    } else {
      setAvailableMonthsForYear([])
      setSelectedMonth('')
    }
  }, [selectedYear, availableMonths])

  const loadChartData = async () => {
    try {
      setChartsLoading(true)
      
      // Build months array from selected year and month
      const monthsToFilter = selectedYear && selectedMonth 
        ? [`${selectedYear}-${selectedMonth.padStart(2, '0')}`]
        : undefined
      
      // Fetch all entries
      const allEntries = await fetchEntries()
      
      // Filter entries by selected month/year if applicable
      let filteredEntries = allEntries
      if (selectedYear && selectedMonth) {
        const monthStr = `${selectedYear}-${selectedMonth.padStart(2, '0')}`
        filteredEntries = allEntries.filter(entry => {
          const entryMonth = entry.date.substring(0, 7) // Extract YYYY-MM
          return entryMonth === monthStr
        })
      }
      
      setEntries(filteredEntries)
      
      // Set default customer for color chart if not set and customers are available
      if (!selectedCustomerForColorChart && filteredEntries.length > 0) {
        const uniqueCustomers = Array.from(new Set(filteredEntries.map(e => e.customer).filter(Boolean)))
        if (uniqueCustomers.length > 0) {
          setSelectedCustomerForColorChart(uniqueCustomers[0])
        }
      }
      
      // Fetch process distribution with month filter
      const processData = await fetchProcessDistribution(monthsToFilter)
      setProcessDistribution(processData)
      
      // Fetch customer distribution with month filter
      const customerData = await fetchCustomerDistribution(monthsToFilter)
      setCustomerDistribution(customerData)
      
      // Color distribution is now calculated from entries directly in the bar chart
      
      // Fetch machine utilization
      const machineData = await fetchMachineUtilization()
      setMachineUtilization(machineData)
    } catch (error) {
      console.error('Error loading chart data:', error)
    } finally {
      setChartsLoading(false)
    }
  }

  const loadShiftDistribution = async () => {
    try {
      setShiftLoading(true)
      const data = await fetchShiftDistribution(selectedDate)
      setShiftDistribution(data)
    } catch (error) {
      console.error('Error loading shift distribution:', error)
    } finally {
      setShiftLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto py-4 md:py-6 px-3 md:px-4">
        {/* Header */}
        <div className="mb-4 md:mb-6">
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm md:text-base text-gray-500 mt-1">
            Overview of dyeing unit operations and statistics
          </p>
        </div>

        {/* Date Selectors */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 mb-4 md:mb-6">
          <div className="bg-white rounded-lg shadow p-6">
            <Label htmlFor="selectedDate" className="flex items-center gap-2 mb-2">
              <Calendar className="h-4 w-4" />
              Daily Statistics Date
            </Label>
            <Input
              id="selectedDate"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full"
            />
          </div>
          
          <div className="bg-white rounded-lg shadow p-6">
            <Label htmlFor="weekStartDate" className="flex items-center gap-2 mb-2">
              <Calendar className="h-4 w-4" />
              Week Start Date
            </Label>
            <Input
              id="weekStartDate"
              type="date"
              value={weekStartDate}
              onChange={(e) => setWeekStartDate(e.target.value)}
              className="w-full"
            />
            <p className="text-xs text-gray-500 mt-1">
              Week ends: {new Date(new Date(weekStartDate).getTime() + 6 * 24 * 60 * 60 * 1000).toLocaleDateString()}
            </p>
          </div>
        </div>

        {/* Weight Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6 mb-4 md:mb-6">
          <WeightStatCard
            title="Day Shift Weight"
            subtitle={`Date: ${new Date(selectedDate).toLocaleDateString()}`}
            value={`${weightStats.dayShift.toFixed(2)} kg`}
            icon={Sun}
            color="bg-yellow-500"
            loading={loading}
          />
          <WeightStatCard
            title="Night Shift Weight"
            subtitle={`Date: ${new Date(selectedDate).toLocaleDateString()}`}
            value={`${weightStats.nightShift.toFixed(2)} kg`}
            icon={Moon}
            color="bg-indigo-500"
            loading={loading}
          />
          <WeightStatCard
            title="Daily Total Weight"
            subtitle={`Date: ${new Date(selectedDate).toLocaleDateString()}`}
            value={`${weightStats.dailyTotal.toFixed(2)} kg`}
            icon={Weight}
            color="bg-green-500"
            loading={loading}
          />
          <WeightStatCard
            title="Weekly Total Weight"
            subtitle={`Week of ${new Date(weekStartDate).toLocaleDateString()}`}
            value={`${weightStats.weeklyTotal.toFixed(2)} kg`}
            icon={BarChart3}
            color="bg-blue-500"
            loading={loading}
          />
        </div>

        {/* Shift Distribution Section */}
        <div className="mb-4 md:mb-6">
          <div className="bg-white rounded-lg shadow p-4 md:p-6">
            <div className="flex items-center justify-between mb-4 md:mb-6">
              <h3 className="text-base md:text-lg font-semibold text-gray-900">
                Shift Distribution
              </h3>
              <PieChartIcon className="h-4 w-4 md:h-5 md:w-5 text-gray-400" />
            </div>

            {shiftLoading ? (
              <div className="flex items-center justify-center h-64 md:h-80">
                <div className="h-48 w-48 md:h-64 md:w-64 bg-gray-200 animate-pulse rounded-full" />
              </div>
            ) : !shiftDistribution || shiftDistribution.totalEntries === 0 ? (
              <div className="text-center py-6 md:py-8 text-sm md:text-base text-gray-500">
                No entries found for {new Date(selectedDate).toLocaleDateString("en-US", {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
                {/* Pie Chart */}
                <div>
                  {/* Tabs */}
                  <div className="flex gap-2 mb-4">
                    <button
                      onClick={() => setShiftViewMode('percentage')}
                      className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                        shiftViewMode === 'percentage'
                          ? 'bg-blue-500 text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      Percentage
                    </button>
                    <button
                      onClick={() => setShiftViewMode('weight')}
                      className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                        shiftViewMode === 'weight'
                          ? 'bg-blue-500 text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      Weight
                    </button>
                  </div>
                  
                  <div style={{ position: 'relative', width: '100%', height: '300px', paddingBottom: '60px' }}>
                    <ResponsiveContainer width="100%" height={240}>
                      <PieChart margin={{ top: 0, right: 0, bottom: 40, left: 0 }}>
                        <Pie
                          data={shiftChartData}
                          cx="50%"
                          cy="45%"
                          labelLine={false}
                          label={(props: any) => {
                            if (shiftViewMode === 'percentage') {
                              return `${props.payload?.percentage || 0}%`
                            } else {
                              return `${(props.payload?.weight || 0).toFixed(2)} kg`
                            }
                          }}
                          outerRadius={80}
                          fill="#8884d8"
                          dataKey="value"
                        >
                          {shiftChartData.map((item, index) => (
                            <Cell key={`cell-${index}`} fill={item.color} />
                          ))}
                        </Pie>
                        <Tooltip 
                          formatter={(value: number, name: string, props: any) => {
                            if (shiftViewMode === 'percentage') {
                              return [`${value} entries`, name]
                            } else {
                              return [`${(props.payload?.weight || 0).toFixed(2)} kg`, name]
                            }
                          }}
                        />
                        <Legend 
                          content={(_props: any) => {
                            const allItems = shiftChartDataForLegend.map((item: { name: string; color: string }) => ({
                              value: item.name,
                              color: item.color,
                            }))
                            return (
                              <CustomLegendContent
                                payload={allItems}
                                hiddenItems={hiddenShiftItems}
                                onItemClick={(name) => {
                                  setHiddenShiftItems(prev => {
                                    const newSet = new Set(prev)
                                    if (newSet.has(name)) {
                                      newSet.delete(name)
                                    } else {
                                      newSet.add(name)
                                    }
                                    return newSet
                                  })
                                }}
                              />
                            )
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Stats */}
                <div className="flex flex-col justify-center space-y-6">
                  <div className="text-center">
                    <div className="text-3xl font-bold text-gray-900">
                      {shiftDistribution.totalEntries}
                    </div>
                    <div className="text-sm text-gray-500 mt-1">
                      Total Entries on {new Date(selectedDate).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </div>
                  </div>

                  <div className="space-y-4">
                    {/* Day Shift */}
                    <div className="flex items-center justify-between p-4 bg-amber-50 rounded-lg border border-amber-200">
                      <div className="flex items-center gap-3">
                        <Sun className="h-6 w-6 text-amber-600" />
                        <div>
                          <div className="text-sm font-medium text-gray-900">Day Shift</div>
                          <div className="text-xs text-gray-500">6:00 AM - 6:00 PM</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-2xl font-bold text-amber-700">
                          {shiftDistribution.dayShift.count}
                        </div>
                        <div className="text-xs text-amber-600">
                          {shiftDistribution.dayShift.percentage}%
                        </div>
                      </div>
                    </div>

                    {/* Night Shift */}
                    <div className="flex items-center justify-between p-4 bg-blue-50 rounded-lg border border-blue-200">
                      <div className="flex items-center gap-3">
                        <Moon className="h-6 w-6 text-blue-600" />
                        <div>
                          <div className="text-sm font-medium text-gray-900">Night Shift</div>
                          <div className="text-xs text-gray-500">6:00 PM - 6:00 AM</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-2xl font-bold text-blue-700">
                          {shiftDistribution.nightShift.count}
                        </div>
                        <div className="text-xs text-blue-600">
                          {shiftDistribution.nightShift.percentage}%
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Month Filter Section */}
        <div className="bg-white rounded-lg shadow p-4 md:p-6 mb-4 md:mb-6">
          <div className="flex items-center justify-between mb-3 md:mb-4">
            <h3 className="text-base md:text-lg font-semibold text-gray-900">
              Filter by Month
            </h3>
            <Calendar className="h-4 w-4 md:h-5 md:w-5 text-gray-400" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
            <div className="space-y-2">
              <Label htmlFor="year-select">Year</Label>
              <Select value={selectedYear} onValueChange={setSelectedYear}>
                <SelectTrigger id="year-select">
                  <SelectValue placeholder="Select year" />
                </SelectTrigger>
                <SelectContent>
                  {availableYears.length === 0 ? (
                    <SelectItem value="loading" disabled>Loading years...</SelectItem>
                  ) : (
                    availableYears.map((year) => (
                      <SelectItem key={year} value={year}>
                        {year}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="month-select">Month</Label>
              <Select 
                value={selectedMonth} 
                onValueChange={setSelectedMonth}
                disabled={!selectedYear || availableMonthsForYear.length === 0}
              >
                <SelectTrigger id="month-select">
                  <SelectValue placeholder={selectedYear ? "Select month" : "Select year first"} />
                </SelectTrigger>
                <SelectContent>
                  {availableMonthsForYear.length === 0 ? (
                    <SelectItem value="no-months" disabled>
                      {selectedYear ? "No months available" : "Select year first"}
                    </SelectItem>
                  ) : (
                    availableMonthsForYear.map((month) => {
                      const monthNum = parseInt(month)
                      const monthName = new Date(2000, monthNum - 1, 1).toLocaleDateString('en-US', { month: 'long' })
                      return (
                        <SelectItem key={month} value={month}>
                          {monthName}
                        </SelectItem>
                      )
                    })
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>
          {selectedYear && selectedMonth && (
            <p className="text-xs text-gray-500 mt-3">
              Showing data for {new Date(parseInt(selectedYear), parseInt(selectedMonth) - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </p>
          )}
        </div>

        {/* Charts Section */}
        <div className="space-y-4 md:space-y-6">
          {/* First Line: Color Distribution - Full Width */}
          <div className="bg-white rounded-lg shadow p-4 md:p-6">
            <div className="flex items-center justify-between mb-3 md:mb-4">
              <h3 className="text-base md:text-lg font-semibold text-gray-900">
                Color Distribution
                {selectedYear && selectedMonth && (
                  <span className="text-xs md:text-sm font-normal text-gray-500 ml-2">
                    (Filtered)
                  </span>
                )}
              </h3>
              <BarChart3 className="h-4 w-4 md:h-5 md:w-5 text-gray-400" />
            </div>
            {chartsLoading ? (
              <div className="space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-12 bg-gray-200 animate-pulse rounded" />
                ))}
              </div>
            ) : entries.length === 0 ? (
              <div className="text-center py-6 md:py-8 text-sm md:text-base text-gray-500">
                No entries available
              </div>
            ) : (
              <div className="w-full -ml-4">
                <ResponsiveContainer width="100%" height={Math.max(400, Object.keys(
                  entries
                    .filter((entry: DyeingEntry) => entry.color && entry.weight)
                    .reduce((acc: Record<string, number>, entry: DyeingEntry) => {
                      const color = entry.color
                      const weightNum = parseFloat(entry.weight.toString().replace(/[^0-9.]/g, '')) || 0
                      if (!acc[color]) {
                        acc[color] = 0
                      }
                      acc[color] += weightNum
                      return acc
                    }, {})
                ).length * 50)}>
                  <BarChart
                    data={Object.entries(
                      entries
                        .filter((entry: DyeingEntry) => entry.color && entry.weight)
                        .reduce((acc: Record<string, number>, entry: DyeingEntry) => {
                          const color = entry.color
                          const weightNum = parseFloat(entry.weight.toString().replace(/[^0-9.]/g, '')) || 0
                          if (!acc[color]) {
                            acc[color] = 0
                          }
                          acc[color] += weightNum
                          return acc
                        }, {})
                    )
                      .map(([color, totalWeight]) => ({
                        color,
                        weight: totalWeight
                      }))
                      .sort((a: { weight: number }, b: { weight: number }) => b.weight - a.weight)}
                    layout="vertical"
                    margin={{ top: 5, right: 30, left: -20, bottom: 5 }}
                    barCategoryGap="2%"
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis 
                      type="number" 
                      label={{ value: 'Weight (kg)', position: 'insideBottom', offset: -5, style: { textAnchor: 'middle', fontSize: 14, fill: '#666' } }}
                      tickFormatter={(value) => {
                        if (value >= 1000) {
                          return `${(value / 1000).toFixed(1)}K`;
                        }
                        return value.toFixed(0);
                      }}
                    />
                    <YAxis 
                      dataKey="color" 
                      type="category" 
                      width={100}
                      tick={{ fontSize: 11 }}
                      style={{ paddingLeft: '0' }}
                    />
                    <Tooltip 
                      formatter={(value: number) => [`${value.toFixed(2)} kg`, 'Weight']}
                      labelFormatter={(label) => `Color: ${label}`}
                    />
                    <Bar 
                      dataKey="weight" 
                      name="Weight (kg)"
                      radius={[0, 4, 4, 0]}
                      barSize={20}
                      label={{ 
                        position: 'right', 
                        formatter: (value: any) => `${Number(value).toFixed(2)} kg`,
                        fill: '#666',
                        fontSize: 11
                      }}
                    >
                      {Object.entries(
                        entries
                          .filter((entry: DyeingEntry) => entry.color && entry.weight)
                          .reduce((acc: Record<string, number>, entry: DyeingEntry) => {
                            const color = entry.color
                            const weightNum = parseFloat(entry.weight.toString().replace(/[^0-9.]/g, '')) || 0
                            if (!acc[color]) {
                              acc[color] = 0
                            }
                            acc[color] += weightNum
                            return acc
                          }, {})
                      )
                        .map(([color, totalWeight]) => ({
                          color,
                          weight: totalWeight
                        }))
                        .sort((a: { weight: number }, b: { weight: number }) => b.weight - a.weight)
                        .map((item: { color: string; weight: number }, index: number) => (
                          <Cell key={`cell-${index}`} fill={getColorHex(item.color)} />
                        ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Second Line: Customer and Process Distribution - Side by Side */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
            {/* Customer Distribution - Pie Chart */}
            <div className="bg-white rounded-lg shadow p-4 md:p-6">
            <div className="flex items-center justify-between mb-3 md:mb-4">
              <h3 className="text-base md:text-lg font-semibold text-gray-900">
                Customer Distribution
                {selectedYear && selectedMonth && (
                  <span className="text-xs md:text-sm font-normal text-gray-500 ml-2">
                    (Filtered)
                  </span>
                )}
              </h3>
              <PieChartIcon className="h-4 w-4 md:h-5 md:w-5 text-gray-400" />
            </div>
            {chartsLoading ? (
              <div className="flex items-center justify-center h-64 md:h-80">
                <div className="h-48 w-48 md:h-64 md:w-64 bg-gray-200 animate-pulse rounded-full" />
              </div>
            ) : customerDistribution.length === 0 ? (
              <div className="text-center py-6 md:py-8 text-sm md:text-base text-gray-500">
                No customer data available
              </div>
            ) : (
              <div className="flex flex-col h-[500px]">
                {/* First Pane: Tabs (20% height) */}
                <div className="flex items-center justify-center" style={{ height: '20%' }}>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setCustomerViewMode('percentage')}
                      className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                        customerViewMode === 'percentage'
                          ? 'bg-blue-500 text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      Percentage
                    </button>
                    <button
                      onClick={() => setCustomerViewMode('weight')}
                      className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                        customerViewMode === 'weight'
                          ? 'bg-blue-500 text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      Weight
                    </button>
                  </div>
                </div>
                
                {/* Second Pane: Chart (60% height) */}
                <div className="flex items-center justify-center" style={{ height: '60%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                      <Pie
                        data={customerChartData}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={(props: any) => {
                          if (customerViewMode === 'percentage') {
                            return `${props.payload?.percentage || 0}%`
                          } else {
                            return `${(props.payload?.weight || 0).toFixed(2)} kg`
                          }
                        }}
                        outerRadius="80%"
                        fill="#8884d8"
                        dataKey="value"
                      >
                        {customerChartData.map((item, index) => (
                          <Cell key={`cell-${index}`} fill={item.color} />
                        ))}
                      </Pie>
                      <Tooltip 
                        formatter={(value: number, name: string, props: any) => {
                          if (customerViewMode === 'percentage') {
                            return [`${value} entries`, name]
                          } else {
                            return [`${(props.payload?.weight || 0).toFixed(2)} kg`, name]
                          }
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                
                {/* Third Pane: Legend (20% height) */}
                <div className="flex items-end justify-center overflow-y-auto pb-2" style={{ height: '20%', minHeight: '100px' }}>
                  <CustomLegendContent
                    payload={customerChartDataForLegend.map(item => ({
                      value: item.name,
                      color: item.color,
                    }))}
                    hiddenItems={hiddenCustomerItems}
                    onItemClick={(name) => {
                      setHiddenCustomerItems(prev => {
                        const newSet = new Set(prev)
                        if (newSet.has(name)) {
                          newSet.delete(name)
                        } else {
                          newSet.add(name)
                        }
                        return newSet
                      })
                    }}
                  />
                </div>
              </div>
            )}
            </div>

            {/* Process Distribution - Pie Chart */}
            <div className="bg-white rounded-lg shadow p-4 md:p-6">
            <div className="flex items-center justify-between mb-3 md:mb-4">
              <h3 className="text-base md:text-lg font-semibold text-gray-900">
                Process Distribution
                {selectedYear && selectedMonth && (
                  <span className="text-xs md:text-sm font-normal text-gray-500 ml-2">
                    (Filtered)
                  </span>
                )}
              </h3>
              <PieChartIcon className="h-4 w-4 md:h-5 md:w-5 text-gray-400" />
            </div>
            {chartsLoading ? (
              <div className="flex items-center justify-center h-64 md:h-80">
                <div className="h-48 w-48 md:h-64 md:w-64 bg-gray-200 animate-pulse rounded-full" />
              </div>
            ) : processDistribution.length === 0 ? (
              <div className="text-center py-6 md:py-8 text-sm md:text-base text-gray-500">
                No process data available
              </div>
            ) : (
              <div className="flex flex-col h-[500px]">
                {/* First Pane: Tabs (20% height) */}
                <div className="flex items-center justify-center" style={{ height: '20%' }}>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setProcessViewMode('percentage')}
                      className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                        processViewMode === 'percentage'
                          ? 'bg-blue-500 text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      Percentage
                    </button>
                    <button
                      onClick={() => setProcessViewMode('weight')}
                      className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                        processViewMode === 'weight'
                          ? 'bg-blue-500 text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      Weight
                    </button>
                  </div>
                </div>
                
                {/* Second Pane: Chart (60% height) */}
                <div className="flex items-center justify-center" style={{ height: '60%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                      <Pie
                        data={processChartData}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={(props: any) => {
                          if (processViewMode === 'percentage') {
                            return `${props.payload?.percentage || 0}%`
                          } else {
                            return `${(props.payload?.weight || 0).toFixed(2)} kg`
                          }
                        }}
                        outerRadius="80%"
                        fill="#8884d8"
                        dataKey="value"
                      >
                        {processChartData.map((item, index) => (
                          <Cell key={`cell-${index}`} fill={item.color} />
                        ))}
                      </Pie>
                      <Tooltip 
                        formatter={(value: number, name: string, props: any) => {
                          if (processViewMode === 'percentage') {
                            return [`${value} entries`, name]
                          } else {
                            return [`${(props.payload?.weight || 0).toFixed(2)} kg`, name]
                          }
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                
                {/* Third Pane: Legend (20% height) */}
                <div className="flex items-end justify-center overflow-y-auto pb-2" style={{ height: '20%', minHeight: '100px' }}>
                  <CustomLegendContent
                    payload={processChartDataForLegend.map(item => ({
                      value: item.name,
                      color: item.color,
                    }))}
                    hiddenItems={hiddenProcessItems}
                    onItemClick={(name) => {
                      setHiddenProcessItems(prev => {
                        const newSet = new Set(prev)
                        if (newSet.has(name)) {
                          newSet.delete(name)
                        } else {
                          newSet.add(name)
                        }
                        return newSet
                      })
                    }}
                  />
                </div>
              </div>
            )}
            </div>
          </div>

          {/* Third Line: Machine Utilization - Full Width */}
          <div className="bg-white rounded-lg shadow p-4 md:p-6">
            <div className="flex items-center justify-between mb-3 md:mb-4">
              <h3 className="text-base md:text-lg font-semibold text-gray-900">
                Machine Utilization
              </h3>
              <BarChart3 className="h-4 w-4 md:h-5 md:w-5 text-gray-400" />
            </div>
            {chartsLoading ? (
              <div className="space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-12 bg-gray-200 animate-pulse rounded" />
                ))}
              </div>
            ) : machineUtilization.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                No machine data available
              </div>
            ) : (
              <div className="space-y-3">
                {(() => {
                  const maxEntries = machineUtilization.length > 0
                    ? Math.max(...machineUtilization.map(m => m.entryCount), 1)
                    : 1
                  return machineUtilization.map((item) => (
                    <MachineStatus
                      key={item.machine}
                      machine={item.machine}
                      status={item.status}
                      utilization={item.utilization}
                      entryCount={item.entryCount}
                      maxEntries={maxEntries}
                    />
                  ))
                })()}
              </div>
            )}
          </div>

          {/* Fourth Line: Customer Color Distribution - Full Width */}
          <div className="bg-white rounded-lg shadow p-4 md:p-6">
            <div className="flex items-center justify-between mb-3 md:mb-4">
              <h3 className="text-base md:text-lg font-semibold text-gray-900">
                Color Distribution by Customer
                {selectedYear && selectedMonth && (
                  <span className="text-xs md:text-sm font-normal text-gray-500 ml-2">
                    (Filtered)
                  </span>
                )}
              </h3>
              <BarChart3 className="h-4 w-4 md:h-5 md:w-5 text-gray-400" />
            </div>
            
            {/* Customer Filter */}
            <div className="mb-4">
              <Label htmlFor="customer-filter" className="mb-2 block">Select Customer</Label>
              <Select 
                value={selectedCustomerForColorChart} 
                onValueChange={setSelectedCustomerForColorChart}
              >
                <SelectTrigger id="customer-filter" className="w-full md:w-[300px]">
                  <SelectValue placeholder="Select a customer" />
                </SelectTrigger>
                <SelectContent>
                  {Array.from(new Set(entries.map(e => e.customer).filter(Boolean)))
                    .sort()
                    .map((customer) => (
                      <SelectItem key={customer} value={customer}>
                        {customer}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            {chartsLoading ? (
              <div className="space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-12 bg-gray-200 animate-pulse rounded" />
                ))}
              </div>
            ) : !selectedCustomerForColorChart ? (
              <div className="text-center py-8 text-gray-500">
                Please select a customer to view color distribution
              </div>
            ) : (() => {
              // Filter entries by selected customer and aggregate by color
              const customerEntries = entries.filter(e => e.customer === selectedCustomerForColorChart)
              
              if (customerEntries.length === 0) {
                return (
                  <div className="text-center py-8 text-gray-500">
                    No data available for selected customer
                  </div>
                )
              }

              // Aggregate colors by weight
              const colorData = Object.entries(
                customerEntries
                  .filter((entry: DyeingEntry) => entry.color && entry.weight)
                  .reduce((acc: Record<string, number>, entry: DyeingEntry) => {
                    const color = entry.color
                    const weightNum = parseFloat(entry.weight.toString().replace(/[^0-9.]/g, '')) || 0
                    if (!acc[color]) {
                      acc[color] = 0
                    }
                    acc[color] += weightNum
                    return acc
                  }, {})
              )
                .map(([color, totalWeight]) => ({
                  color,
                  weight: totalWeight
                }))
                .sort((a: { weight: number }, b: { weight: number }) => b.weight - a.weight)

              if (colorData.length === 0) {
                return (
                  <div className="text-center py-8 text-gray-500">
                    No color data available for selected customer
                  </div>
                )
              }

              return (
                <div className="w-full -ml-4">
                  <ResponsiveContainer width="100%" height={Math.max(400, colorData.length * 50)}>
                    <BarChart
                      data={colorData}
                      layout="vertical"
                      margin={{ top: 5, right: 30, left: -20, bottom: 5 }}
                      barCategoryGap="2%"
                    >
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis 
                        type="number" 
                        label={{ value: 'Weight (kg)', position: 'insideBottom', offset: -5, style: { textAnchor: 'middle', fontSize: 14, fill: '#666' } }}
                        tickFormatter={(value) => {
                          if (value >= 1000) {
                            return `${(value / 1000).toFixed(1)}K`;
                          }
                          return value.toFixed(0);
                        }}
                      />
                      <YAxis 
                        dataKey="color" 
                        type="category" 
                        width={100}
                        tick={{ fontSize: 11 }}
                        style={{ paddingLeft: '0' }}
                      />
                      <Tooltip 
                        formatter={(value: number) => [`${value.toFixed(2)} kg`, 'Weight']}
                        labelFormatter={(label) => `Color: ${label}`}
                      />
                      <Bar 
                        dataKey="weight" 
                        name="Weight (kg)"
                        radius={[0, 4, 4, 0]}
                        barSize={20}
                        label={{ 
                          position: 'right', 
                          formatter: (value: any) => `${Number(value).toFixed(2)} kg`,
                          fill: '#666',
                          fontSize: 11
                        }}
                      >
                        {colorData.map((item: { color: string; weight: number }, index: number) => (
                          <Cell key={`cell-${index}`} fill={getColorHex(item.color)} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )
            })()}
          </div>
        </div>
      </div>
    </div>
  )
}

function MachineStatus({
  machine,
  entryCount,
  maxEntries,
}: {
  machine: string
  status?: string
  utilization?: number
  entryCount: number
  maxEntries: number
}) {
  // Calculate bar width based on entry count (scaled to max entries)
  const barWidth = maxEntries > 0 ? (entryCount / maxEntries) * 100 : 0

  return (
    <div className="flex items-center justify-between">
      <div className="flex-1">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-sm font-medium text-gray-900">{machine}</span>
          <span className="text-xs text-gray-500">({entryCount} entries)</span>
        </div>
        {entryCount > 0 && (
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-blue-500 h-2 rounded-full transition-all duration-300"
              style={{ width: `${barWidth}%` }}
            />
          </div>
        )}
      </div>
      <span className="text-sm text-gray-500 ml-4">{entryCount}</span>
    </div>
  )
}

function WeightStatCard({ 
  title, 
  subtitle,
  value, 
  icon: Icon, 
  color,
  loading 
}: { 
  title: string
  subtitle: string
  value: string
  icon: React.ElementType
  color: string
  loading: boolean
}) {
  return (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="flex items-center justify-between mb-4">
        <div className={`${color} p-3 rounded-lg`}>
          <Icon className="h-6 w-6 text-white" />
        </div>
      </div>
      <div>
        <p className="text-sm text-gray-500 mb-1">{title}</p>
        {loading ? (
          <div className="h-8 bg-gray-200 animate-pulse rounded mb-2" />
        ) : (
          <p className="text-2xl font-bold text-gray-900 mb-2">{value}</p>
        )}
        <p className="text-xs text-gray-400">{subtitle}</p>
      </div>
    </div>
  )
}

