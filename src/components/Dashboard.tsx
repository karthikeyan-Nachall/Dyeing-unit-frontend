import React, { useState, useEffect, useMemo } from "react"
import {
  BarChart3,
  Calendar,
  Sun,
  Moon,
  Weight,
  TrendingUp,
} from "lucide-react"
import { 
  Cell, 
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer, 
  Tooltip
} from "recharts"
import { 
  fetchDailyWeight, 
  fetchWeeklyWeight,
  fetchProcessDistribution,
  fetchMachineUtilization,
  type ProcessDistribution,
  type MachineUtilization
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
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

function WeightStatCard({ 
  title, 
  subtitle,
  value, 
  icon: Icon, 
  color,
  loading,
  variance
}: { 
  title: string
  subtitle: string
  value: string
  icon: React.ElementType
  color: string
  loading: boolean
  variance?: {
    value: number
    label: string
  } | null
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
        {variance && (
          <p className="text-xs mt-1">
            {variance.label}: <span className={variance.value >= 0 ? 'text-green-600' : 'text-red-600'}>
              {variance.value >= 0 ? '+' : ''}{variance.value.toFixed(2)}%
            </span>
          </p>
        )}
      </div>
    </div>
  )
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
  
  const [yesterdayData, setYesterdayData] = useState<{
    dayShiftWeight: number
    nightShiftWeight: number
    totalWeight: number
    date: string
  } | null>(null)
  
  const [previousWeekData, setPreviousWeekData] = useState<{
    totalWeight: number
    weekStartDate: string
  } | null>(null)
  
  const [processDistribution, setProcessDistribution] = useState<ProcessDistribution[]>([])
  const [machineUtilization, setMachineUtilization] = useState<MachineUtilization[]>([])
  const [entries, setEntries] = useState<DyeingEntry[]>([])
  const [selectedYear, setSelectedYear] = useState<string>('')
  const [selectedMonth, setSelectedMonth] = useState<string>('')
  const [availableMonths, setAvailableMonths] = useState<string[]>([])
  const [availableYears, setAvailableYears] = useState<string[]>([])
  const [availableMonthsForYear, setAvailableMonthsForYear] = useState<string[]>([])
  
  const [loading, setLoading] = useState(false)
  const [chartsLoading, setChartsLoading] = useState(false)
  
  // Track hidden items for each chart (currently not used but kept for future functionality)
  const [hiddenProcessItems] = useState<Set<string>>(new Set())
  
  // Customer color distribution chart state
  const [selectedCustomerForColorChart, setSelectedCustomerForColorChart] = useState<string>('')
  const [showAllCustomersInColorChart, setShowAllCustomersInColorChart] = useState(false)
  
  // Tab state
  const [activeTab, setActiveTab] = useState<'daily' | 'monthly'>('daily')
  
  // Customer table state
  const [showAllCustomers, setShowAllCustomers] = useState(false)
  
  // Line chart state
  const [chartDateRange, setChartDateRange] = useState<'7days' | '30days' | 'custom'>('7days')
  const [customStartDate, setCustomStartDate] = useState<string>('')
  const [customEndDate, setCustomEndDate] = useState<string>('')
  const [dailyWeightData, setDailyWeightData] = useState<Array<{date: string, weight: number}>>([])
  const [chartLoading, setChartLoading] = useState(false)
  
  // Monthly line chart state
  const [monthlyWeightData, setMonthlyWeightData] = useState<Array<{month: string, weight: number}>>([])
  const [monthlyChartLoading, setMonthlyChartLoading] = useState(false)
  const [monthlyChartYear, setMonthlyChartYear] = useState<string>('')

  useEffect(() => {
    loadWeightStats()
  }, [selectedDate, weekStartDate])

  useEffect(() => {
    loadDailyWeightChart()
  }, [chartDateRange, customStartDate, customEndDate])

  useEffect(() => {
    loadAvailableMonths()
    loadChartData()
  }, [])

  useEffect(() => {
    loadChartData()
  }, [selectedYear, selectedMonth, activeTab])

  useEffect(() => {
    // Set default year to current year or first available year
    if (!monthlyChartYear && availableYears.length > 0) {
      const currentYear = new Date().getFullYear().toString()
      if (availableYears.includes(currentYear)) {
        setMonthlyChartYear(currentYear)
      } else {
        setMonthlyChartYear(availableYears[0])
      }
    }
  }, [availableYears, monthlyChartYear])

  useEffect(() => {
    loadMonthlyWeightData()
  }, [monthlyChartYear])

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

  // Memoized top customers by weight
  const topCustomers = useMemo(() => {
    const customerArray = Object.entries(customerWeights)
      .map(([customer, weight]) => ({
        customer,
        weight: parseFloat(weight.toFixed(2))
      }))
      .sort((a, b) => b.weight - a.weight)
    
    return customerArray
  }, [customerWeights])

  // Memoized process chart data for legend (all items with colors)
  const processChartDataForLegend = useMemo(() => {
    if (!processDistribution.length) return []
    
    return processDistribution.map((item, index) => {
      return {
        name: item.process,
        value: item.totalWeight,
        weight: item.totalWeight,
        color: getPieColorForIndex(index),
      }
    })
  }, [processDistribution])

  // Memoized process chart data - filtered to exclude hidden items
  const processChartData = useMemo(() => {
    const visibleData = processChartDataForLegend.filter(item => !hiddenProcessItems.has(item.name))
    if (visibleData.length === 0) return []
    
    return visibleData
  }, [processChartDataForLegend, hiddenProcessItems])



  const loadWeightStats = async () => {
    try {
      setLoading(true)
      
      // Fetch daily weight stats
      const dailyData = await fetchDailyWeight(selectedDate)
      
      // Fetch weekly weight stats
      const weeklyData = await fetchWeeklyWeight(weekStartDate)
      
      // Calculate yesterday's date
      const selectedDateObj = new Date(selectedDate)
      const yesterdayDateObj = new Date(selectedDateObj)
      yesterdayDateObj.setDate(yesterdayDateObj.getDate() - 1)
      const yesterdayDateStr = yesterdayDateObj.toISOString().split('T')[0]
      
      // Fetch yesterday's data
      try {
        const yesterdayDailyData = await fetchDailyWeight(yesterdayDateStr)
        setYesterdayData({
          dayShiftWeight: parseFloat((yesterdayDailyData.dayShiftWeight || 0).toFixed(2)),
          nightShiftWeight: parseFloat((yesterdayDailyData.nightShiftWeight || 0).toFixed(2)),
          totalWeight: parseFloat((yesterdayDailyData.totalWeight || 0).toFixed(2)),
          date: yesterdayDateStr
        })
      } catch (error) {
        // If yesterday's data doesn't exist, set to null
        setYesterdayData(null)
      }
      
      // Calculate previous week's start date
      const weekStartDateObj = new Date(weekStartDate)
      const previousWeekStartDateObj = new Date(weekStartDateObj)
      previousWeekStartDateObj.setDate(previousWeekStartDateObj.getDate() - 7)
      const previousWeekStartDateStr = previousWeekStartDateObj.toISOString().split('T')[0]
      
      // Fetch previous week's data
      try {
        const previousWeekData = await fetchWeeklyWeight(previousWeekStartDateStr)
        setPreviousWeekData({
          totalWeight: parseFloat((previousWeekData.totalWeight || 0).toFixed(2)),
          weekStartDate: previousWeekStartDateStr
        })
      } catch (error) {
        // If previous week's data doesn't exist, set to null
        setPreviousWeekData(null)
      }
      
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
      
      // Color distribution is now calculated from entries directly in the bar chart
      
      // Fetch machine utilization with month filter (only for monthly tab)
      const machineData = await fetchMachineUtilization(activeTab === 'monthly' ? monthsToFilter : undefined)
      setMachineUtilization(machineData)
    } catch (error) {
      console.error('Error loading chart data:', error)
    } finally {
      setChartsLoading(false)
    }
  }

  const loadMonthlyWeightData = async () => {
    try {
      setMonthlyChartLoading(true)
      
      if (!monthlyChartYear) {
        setMonthlyWeightData([])
        return
      }
      
      // Fetch all entries for the selected year (not filtered by selectedMonth)
      const allEntries = await fetchEntries()
      
      // Filter entries to only include the selected year
      const yearEntries = allEntries.filter(entry => {
        if (!entry.date) return false
        const entryYear = entry.date.substring(0, 4) // Extract YYYY
        return entryYear === monthlyChartYear
      })
      
      // Always show all 12 months
      const allMonths = [
        { num: 1, name: 'Jan' },
        { num: 2, name: 'Feb' },
        { num: 3, name: 'Mar' },
        { num: 4, name: 'Apr' },
        { num: 5, name: 'May' },
        { num: 6, name: 'Jun' },
        { num: 7, name: 'Jul' },
        { num: 8, name: 'Aug' },
        { num: 9, name: 'Sep' },
        { num: 10, name: 'Oct' },
        { num: 11, name: 'Nov' },
        { num: 12, name: 'Dec' }
      ]
      
      // Aggregate weight data for each month from yearEntries
      const monthlyData = allMonths.map(({ num, name }) => {
        const monthStr = `${monthlyChartYear}-${num.toString().padStart(2, '0')}`
        const monthEntries = yearEntries.filter(entry => {
          if (!entry.date) return false
          const entryMonth = entry.date.substring(0, 7) // Extract YYYY-MM
          return entryMonth === monthStr
        })
        
        const totalWeight = monthEntries.reduce((sum, entry) => {
          if (!entry.weight) return sum
          const weightNum = parseFloat(entry.weight.toString().replace(/[^0-9.]/g, '')) || 0
          return sum + weightNum
        }, 0)
        
        return {
          month: name,
          weight: parseFloat(totalWeight.toFixed(2))
        }
      })
      
      setMonthlyWeightData(monthlyData)
    } catch (error) {
      console.error('Error loading monthly weight data:', error)
      setMonthlyWeightData([])
    } finally {
      setMonthlyChartLoading(false)
    }
  }

  const loadDailyWeightChart = async () => {
    try {
      setChartLoading(true)
      
      let startDate: Date
      let endDate = new Date()
      
      // Calculate date range based on selection
      if (chartDateRange === '7days') {
        startDate = new Date()
        startDate.setDate(startDate.getDate() - 7)
      } else if (chartDateRange === '30days') {
        startDate = new Date()
        startDate.setDate(startDate.getDate() - 30)
      } else {
        // Custom date range
        if (!customStartDate || !customEndDate) {
          setDailyWeightData([])
          return
        }
        startDate = new Date(customStartDate)
        endDate = new Date(customEndDate)
      }
      
      // Generate array of dates
      const dates: string[] = []
      const currentDate = new Date(startDate)
      while (currentDate <= endDate) {
        dates.push(currentDate.toISOString().split('T')[0])
        currentDate.setDate(currentDate.getDate() + 1)
      }
      
      // Fetch weight data for each date
      const weightDataPromises = dates.map(async (date) => {
        try {
          const data = await fetchDailyWeight(date)
          return {
            date: date,
            weight: parseFloat((data.totalWeight || 0).toFixed(2))
          }
        } catch (error) {
          // Return 0 if no data for this date
          return {
            date: date,
            weight: 0
          }
        }
      })
      
      const weightData = await Promise.all(weightDataPromises)
      setDailyWeightData(weightData)
    } catch (error) {
      console.error('Error loading daily weight chart:', error)
      setDailyWeightData([])
    } finally {
      setChartLoading(false)
    }
  }


  return (
    <div className="min-h-screen bg-gray-50">
      <div className="w-full py-4 md:py-6 px-4 md:px-6 lg:px-8 xl:px-12 2xl:px-16">
        {/* Header */}
        <div className="mb-4 md:mb-6">
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm md:text-base text-gray-500 mt-1">
            Overview of dyeing unit operations and statistics
          </p>
        </div>

        {/* Tabs */}
        <div className="mb-6">
          <div className="border-b border-gray-200">
            <nav className="-mb-px flex space-x-8">
              <button
                onClick={() => setActiveTab('daily')}
                className={`py-4 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'daily'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                Daily Statistics
              </button>
              <button
                onClick={() => setActiveTab('monthly')}
                className={`py-4 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'monthly'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                Monthly Statistics
              </button>
            </nav>
          </div>
        </div>

        {/* Daily Statistics Section */}
        {activeTab === 'daily' && (
        <div className="bg-white rounded-lg shadow p-4 md:p-6 mb-4 md:mb-6">

        {/* Date Selectors */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 mb-6">
            <div>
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
          
            <div>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6 mb-6">
          <WeightStatCard
            title="Day Shift Weight"
            subtitle={`Date: ${new Date(selectedDate).toLocaleDateString()}`}
            value={`${weightStats.dayShift.toFixed(2)} kg`}
            icon={Sun}
            color="bg-yellow-500"
            loading={loading}
            variance={yesterdayData && yesterdayData.dayShiftWeight > 0 ? {
              value: ((weightStats.dayShift - yesterdayData.dayShiftWeight) / yesterdayData.dayShiftWeight) * 100,
              label: `Variance (vs ${new Date(yesterdayData.date).toLocaleDateString()})`
            } : null}
          />
          <WeightStatCard
            title="Night Shift Weight"
            subtitle={`Date: ${new Date(selectedDate).toLocaleDateString()}`}
            value={`${weightStats.nightShift.toFixed(2)} kg`}
            icon={Moon}
            color="bg-indigo-500"
            loading={loading}
            variance={yesterdayData && yesterdayData.nightShiftWeight > 0 ? {
              value: ((weightStats.nightShift - yesterdayData.nightShiftWeight) / yesterdayData.nightShiftWeight) * 100,
              label: `Variance (vs ${new Date(yesterdayData.date).toLocaleDateString()})`
            } : null}
          />
          <WeightStatCard
            title="Daily Total Weight"
            subtitle={`Date: ${new Date(selectedDate).toLocaleDateString()}`}
            value={`${weightStats.dailyTotal.toFixed(2)} kg`}
            icon={Weight}
            color="bg-green-500"
            loading={loading}
            variance={yesterdayData && yesterdayData.totalWeight > 0 ? {
              value: ((weightStats.dailyTotal - yesterdayData.totalWeight) / yesterdayData.totalWeight) * 100,
              label: `Variance (vs ${new Date(yesterdayData.date).toLocaleDateString()})`
            } : null}
          />
          <WeightStatCard
            title="Weekly Total Weight"
            subtitle={`Week of ${new Date(weekStartDate).toLocaleDateString()}`}
            value={`${weightStats.weeklyTotal.toFixed(2)} kg`}
            icon={BarChart3}
            color="bg-blue-500"
            loading={loading}
            variance={previousWeekData && previousWeekData.totalWeight > 0 ? {
              value: ((weightStats.weeklyTotal - previousWeekData.totalWeight) / previousWeekData.totalWeight) * 100,
              label: `Variance (vs Week of ${new Date(previousWeekData.weekStartDate).toLocaleDateString()})`
            } : null}
          />
        </div>

          {/* Daily Weight Line Chart */}
          <div className="bg-white rounded-lg shadow p-4 md:p-6">
            <div className="mb-4 md:mb-6 flex items-center justify-between flex-wrap gap-4">
              <h3 className="text-base md:text-lg font-semibold text-gray-900">
                Daily Total Weight Trend
              </h3>
              <div className="flex gap-2">
                <button
                  onClick={() => setChartDateRange('7days')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    chartDateRange === '7days'
                      ? 'bg-blue-500 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  Last 7 Days
                </button>
                <button
                  onClick={() => setChartDateRange('30days')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    chartDateRange === '30days'
                      ? 'bg-blue-500 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  Last 30 Days
                </button>
                <button
                  onClick={() => setChartDateRange('custom')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    chartDateRange === 'custom'
                      ? 'bg-blue-500 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  Custom Range
                </button>
              </div>
            </div>

            {/* Custom Date Range Inputs */}
            {chartDateRange === 'custom' && (
              <div className="mb-4 flex gap-4 items-center">
                <div>
                  <Label htmlFor="custom-start-date" className="mb-2 block text-sm">Start Date</Label>
                  <Input
                    id="custom-start-date"
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="w-full"
                  />
                    </div>
                <div>
                  <Label htmlFor="custom-end-date" className="mb-2 block text-sm">End Date</Label>
                  <Input
                    id="custom-end-date"
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="w-full"
                  />
                    </div>
                  </div>
            )}

            {chartLoading ? (
              <div className="flex items-center justify-center h-48 md:h-60">
                <div className="h-36 w-36 md:h-48 md:w-48 bg-gray-200 animate-pulse rounded" />
                        </div>
            ) : dailyWeightData.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                {chartDateRange === 'custom' && (!customStartDate || !customEndDate)
                  ? 'Please select start and end dates'
                  : 'No data available for the selected period'}
                      </div>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <LineChart
                  data={dailyWeightData.map(item => ({
                    ...item,
                    date: new Date(item.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                  }))}
                  margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis label={{ value: 'Weight in kgs', angle: -90, position: 'insideLeft' }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="weight" stroke="#8884d8" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            )}
                        </div>
                        </div>
        )}

        {/* Monthly Statistics Section */}
        {activeTab === 'monthly' && (
          <React.Fragment>
        {/* Charts Section Header with Filters */}
        <div className="mb-4 md:mb-6 flex items-center justify-between">
                        <div>
            {selectedYear && selectedMonth && (
              <p className="text-sm text-gray-600">
                Showing data for {new Date(parseInt(selectedYear), parseInt(selectedMonth) - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
              <Select value={selectedYear} onValueChange={setSelectedYear}>
              <SelectTrigger id="year-select" className="w-[100px] h-9 text-sm">
                <SelectValue placeholder="Year" />
                </SelectTrigger>
                <SelectContent>
                  {availableYears.length === 0 ? (
                  <SelectItem value="loading" disabled>Loading...</SelectItem>
                  ) : (
                    availableYears.map((year) => (
                      <SelectItem key={year} value={year}>
                        {year}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              <Select 
                value={selectedMonth} 
                onValueChange={setSelectedMonth}
                disabled={!selectedYear || availableMonthsForYear.length === 0}
              >
              <SelectTrigger id="month-select" className="w-[120px] h-9 text-sm">
                <SelectValue placeholder="Month" />
                </SelectTrigger>
                <SelectContent>
                  {availableMonthsForYear.length === 0 ? (
                    <SelectItem value="no-months" disabled>
                    {selectedYear ? "No months" : "Select year"}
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

        {/* Charts Section */}
        <div className="space-y-4 md:space-y-6">
          {/* Monthly Weight Trend Line Chart */}
          <div className="bg-white rounded-lg shadow p-4 md:p-6">
            {/* Header with Icon, Title, Year Selector, and Percentage Change */}
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-gray-100 rounded-full">
                  <TrendingUp className="h-5 w-5 text-gray-700" />
                </div>
                <h3 className="text-base md:text-lg font-semibold text-gray-900">
                  Monthly Weight Trend
                </h3>
              </div>
              <div className="flex items-center gap-3">
                <Select value={monthlyChartYear} onValueChange={setMonthlyChartYear}>
                  <SelectTrigger className="w-[100px] h-9 text-sm">
                    <SelectValue placeholder="Year" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableYears.length === 0 ? (
                      <SelectItem value="loading" disabled>Loading...</SelectItem>
                    ) : (
                      availableYears.map((year) => (
                        <SelectItem key={year} value={year}>
                          {year}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                {monthlyWeightData.length > 0 && (() => {
                  const firstMonth = monthlyWeightData[0]?.weight || 0
                  const lastMonth = monthlyWeightData[monthlyWeightData.length - 1]?.weight || 0
                  const percentageChange = firstMonth > 0 
                    ? ((lastMonth - firstMonth) / firstMonth) * 100 
                    : 0
                  const isPositive = percentageChange >= 0
                  return (
                    <span className={`text-sm font-semibold ${isPositive ? 'text-green-600' : 'text-red-600'}`}>
                      {isPositive ? '+' : ''}{percentageChange.toFixed(1)}%
                    </span>
                  )
                })()}
              </div>
            </div>

            {monthlyChartLoading ? (
              <div className="flex items-center justify-center h-48 md:h-60">
                <div className="h-36 w-36 md:h-48 md:w-48 bg-gray-200 animate-pulse rounded" />
              </div>
            ) : !monthlyChartYear ? (
              <div className="text-center py-8 text-gray-500">
                Please select a year to view monthly weight trend
              </div>
            ) : monthlyWeightData.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                No data available for {monthlyChartYear}
              </div>
            ) : (
              <>
                {/* Chart */}
                <div className="w-full mb-6">
                  <ResponsiveContainer width="100%" height={250}>
                    <LineChart
                      data={monthlyWeightData}
                      margin={{ top: 10, right: 20, left: 20, bottom: 10 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis 
                        dataKey="month"
                        tick={{ fontSize: 11, fill: '#666' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis 
                        label={{ value: 'Weight in kgs', angle: -90, position: 'insideLeft', style: { textAnchor: 'middle', fontSize: 12, fill: '#666' } }}
                        tick={{ fontSize: 11, fill: '#666' }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(value) => {
                          if (value >= 1000) {
                            return `${(value / 1000).toFixed(1)}K`
                          }
                          return value.toFixed(0)
                        }}
                      />
                      <Tooltip 
                        formatter={(value: number) => [`${value.toFixed(2)} kg`, 'Weight']}
                        labelFormatter={(label) => `Month: ${label}`}
                        contentStyle={{ 
                          backgroundColor: 'white', 
                          border: '1px solid #e5e7eb',
                          borderRadius: '6px',
                          padding: '8px'
                        }}
                      />
                      <Line 
                        type="monotone" 
                        dataKey="weight" 
                        stroke="#a855f7" 
                        strokeWidth={3}
                        dot={false}
                        activeDot={{ r: 6, fill: '#a855f7', stroke: '#9333ea', strokeWidth: 2 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                {/* Total Weight Display */}
                {(() => {
                  const totalWeight = monthlyWeightData.reduce((sum, item) => sum + item.weight, 0)
                  const firstMonth = monthlyWeightData[0]?.weight || 0
                  const lastMonth = monthlyWeightData[monthlyWeightData.length - 1]?.weight || 0
                  const percentageChange = firstMonth > 0 
                    ? ((lastMonth - firstMonth) / firstMonth) * 100 
                    : 0
                  
                  return (
                    <div className="border-t border-gray-100 pt-4">
                      <div className="flex items-baseline gap-2 mb-2">
                        <span className="text-3xl md:text-4xl font-bold text-gray-900">
                          {totalWeight >= 1000 
                            ? `${(totalWeight / 1000).toFixed(1)}K` 
                            : totalWeight.toFixed(0)}
                        </span>
                        <span className="text-sm text-gray-600">kg</span>
                      </div>
                      <p className="text-xs text-gray-500">
                        {percentageChange >= 0 ? 'Increased' : 'Decreased'} by {Math.abs(percentageChange).toFixed(1)}% from first to last month in {monthlyChartYear}
                      </p>
                    </div>
                  )
                })()}
              </>
          )}
        </div>

          {/* First Line: Color Distribution by Customer and Customer Distribution - Side by Side */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
            {/* Color Distribution by Customer */}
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
                  value={showAllCustomersInColorChart ? 'ALL' : selectedCustomerForColorChart} 
                  onValueChange={(value) => {
                    if (value === 'ALL') {
                      setShowAllCustomersInColorChart(true)
                      setSelectedCustomerForColorChart('')
                    } else {
                      setShowAllCustomersInColorChart(false)
                      setSelectedCustomerForColorChart(value)
                    }
                  }}
                >
                  <SelectTrigger id="customer-filter" className="w-full md:w-[300px]">
                    <SelectValue placeholder="Select a customer" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Customers</SelectItem>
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
              ) : !selectedCustomerForColorChart && !showAllCustomersInColorChart ? (
                <div className="text-center py-8 text-gray-500">
                  Please select a customer to view color distribution
              </div>
              ) : (() => {
                // Filter entries by selected customer (or use all entries if "All Customers" is selected) and aggregate by color
                const customerEntries = showAllCustomersInColorChart 
                  ? entries 
                  : entries.filter(e => e.customer === selectedCustomerForColorChart)
                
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
                    <ResponsiveContainer width="100%" height={Math.max(300, colorData.length * 40)}>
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

            {/* Customer Distribution - Table */}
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
            </div>
            {chartsLoading ? (
              <div className="space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-12 bg-gray-200 animate-pulse rounded" />
                ))}
              </div>
            ) : topCustomers.length === 0 ? (
              <div className="text-center py-6 md:py-8 text-sm md:text-base text-gray-500">
                No customer data available
              </div>
            ) : (
              <div className="w-full">
                <div className="mb-4 flex justify-end">
                    <button
                    onClick={() => setShowAllCustomers(!showAllCustomers)}
                    className="px-4 py-2 bg-blue-500 text-white rounded-md text-sm font-medium hover:bg-blue-600 transition-colors"
                  >
                    {showAllCustomers ? 'Show Top 10' : 'View All Customers'}
                    </button>
                  </div>
                <div className="border border-gray-200 rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">#</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead className="text-right">Total Weight (kg)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(showAllCustomers ? topCustomers : topCustomers.slice(0, 10)).map((item: {customer: string, weight: number}, index: number) => (
                        <TableRow key={item.customer}>
                          <TableCell className="font-medium">{index + 1}</TableCell>
                          <TableCell className="font-medium">{item.customer}</TableCell>
                          <TableCell className="text-right">{item.weight.toFixed(2)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {!showAllCustomers && topCustomers.length > 10 && (
                  <p className="text-xs text-gray-500 mt-2 text-center">
                    Showing top 10 of {topCustomers.length} customers
                  </p>
                )}
              </div>
            )}
            </div>
            </div>

          {/* Second Line: Process Distribution and Machine Utilization - Side by Side */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 items-stretch">
            {/* Process Distribution - Bar Chart */}
            <div className="bg-white rounded-lg shadow p-4 md:p-6 flex flex-col">
            <div className="flex items-center justify-between mb-3 md:mb-4">
              <h3 className="text-base md:text-lg font-semibold text-gray-900">
                Process Distribution
                {selectedYear && selectedMonth && (
                  <span className="text-xs md:text-sm font-normal text-gray-500 ml-2">
                    (Filtered)
                  </span>
                )}
              </h3>
              <BarChart3 className="h-4 w-4 md:h-5 md:w-5 text-gray-400" />
            </div>
            {chartsLoading ? (
              <div className="flex items-center justify-center flex-1 min-h-[300px]">
                <div className="h-full w-full bg-gray-200 animate-pulse rounded" />
              </div>
            ) : processDistribution.length === 0 ? (
              <div className="text-center py-6 md:py-8 text-sm md:text-base text-gray-500 flex-1 flex items-center justify-center">
                No process data available
              </div>
            ) : (
              <div className="w-full flex-1 min-h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={processChartData}
                    margin={{ top: 5, right: 30, left: 20, bottom: 60 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis 
                      dataKey="name" 
                      angle={-45}
                      textAnchor="end"
                      height={80}
                      tick={{ fontSize: 11 }}
                    />
                    <YAxis 
                      label={{ 
                        value: 'Weight (kg)', 
                        angle: -90, 
                        position: 'insideLeft',
                        style: { textAnchor: 'middle', fontSize: 12, fill: '#666' }
                      }}
                      tick={{ fontSize: 11 }}
                      tickFormatter={(value) => {
                        if (value >= 1000) {
                          return `${(value / 1000).toFixed(1)}K`
                        }
                        return value.toFixed(0)
                      }}
                    />
                    <Tooltip 
                      formatter={(_value: number, _name: string, props: any) => {
                        return [`${(props.payload?.weight || 0).toFixed(2)} kg`, props.payload?.name || '']
                      }}
                      contentStyle={{ 
                        backgroundColor: 'white', 
                        border: '1px solid #e5e7eb',
                        borderRadius: '6px',
                        padding: '8px'
                      }}
                    />
                    <Bar 
                      dataKey="value" 
                      fill="#3b82f6"
                      radius={[4, 4, 0, 0]}
                      label={{
                        position: 'insideTop',
                        formatter: (value: any) => {
                          const numValue = typeof value === 'number' ? value : parseFloat(value) || 0
                          if (numValue >= 1000) {
                            return `${(numValue / 1000).toFixed(1)}K kg`
                          }
                          return `${numValue.toFixed(1)} kg`
                        },
                        fill: '#fff',
                        fontSize: 11,
                        fontWeight: 'bold'
                      }}
                    >
                      {processChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

            {/* Machine Utilization Table */}
          <div className="bg-white rounded-lg shadow p-4 md:p-6 flex flex-col">
            <div className="flex items-center justify-between mb-3 md:mb-4">
              <h3 className="text-base md:text-lg font-semibold text-gray-900">
                Machine Utilization
              </h3>
              <BarChart3 className="h-4 w-4 md:h-5 md:w-5 text-gray-400" />
            </div>
            {chartsLoading ? (
              <div className="space-y-3 flex-1">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-12 bg-gray-200 animate-pulse rounded" />
                ))}
              </div>
            ) : machineUtilization.length === 0 ? (
              <div className="text-center py-8 text-gray-500 flex-1 flex items-center justify-center">
                No machine data available
              </div>
            ) : (
              <div className="overflow-x-auto flex-1">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Machine Name</TableHead>
                      <TableHead className="text-right">Total Weight (kg)</TableHead>
                      <TableHead className="text-right">Total Running Time (hrs)</TableHead>
                      <TableHead className="text-right">Total Idle Time (hrs)</TableHead>
                      <TableHead className="text-right">Machine Utilization %</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {machineUtilization.map((item) => (
                      <TableRow key={item.machine}>
                        <TableCell className="font-medium">{item.machine}</TableCell>
                        <TableCell className="text-right">
                          {(item.totalWeight ?? 0).toFixed(2)}
                        </TableCell>
                        <TableCell className="text-right">
                          {(item.totalRunningTime ?? 0).toFixed(2)}
                        </TableCell>
                        <TableCell className="text-right">
                          {(item.totalIdleTime ?? 0).toFixed(2)}
                        </TableCell>
                        <TableCell className="text-right">
                          {(item.utilizationPercentage ?? 0).toFixed(2)}%
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
            </div>
            </div>
          </React.Fragment>
        )}
      </div>
    </div>
  )
}
