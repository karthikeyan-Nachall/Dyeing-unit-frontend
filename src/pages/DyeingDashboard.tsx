import React, { useState, useEffect, useMemo } from "react"
import {
  BarChart3,
  Calendar,
  Sun,
  Moon,
  Weight,
  TrendingUp,
  FlaskConical,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  PauseCircle,
  XCircle,
  CheckCircle
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useAuth } from "@/contexts/AuthContext"
import { WeightStatCard } from "@/components/WeightStatCard"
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
  Tooltip,
  PieChart,
  Pie
} from "recharts"
import {
  fetchDailyWeight,
  fetchWeeklyWeight,
  calculateDailyWeight,
  calculateWeeklyWeight,
  fetchProcessDistribution,
  fetchMachineUtilization,
  type ProcessDistribution,
  type MachineUtilization
} from "@/services/analytics"
import { fetchEntries, type DyeingEntry } from "@/services/dyeingApi"
import StatCard from "@/components/StatCard"
import LoadingSpinner from "@/components/LoadingSpinner"
import Header from "@/components/Header"
import { enquiryService } from "@/services/api"

// Color palette for charts
const getPieColorForIndex = (index: number): string => {
  const colors = [
    '#3b82f6', '#10b981', '#a855f7', '#f97316', '#ec4899',
    '#6366f1', '#14b8a6', '#ef4444', '#f59e0b', '#8b5cf6',
  ];
  return colors[index % colors.length];
}

const getColorHex = (colorName: string): string => {
  if (!colorName) return '#8884d8';
  const colorMap: Record<string, string> = {
    'red': '#ef4444', 'green': '#10b981', 'blue': '#3b82f6', 'yellow': '#fbbf24',
    'orange': '#f97316', 'purple': '#a855f7', 'pink': '#ec4899', 'gray': '#6b7280',
    'navy': '#1e3a8a', 'maroon': '#991b1b', 'teal': '#14b8a6', 'indigo': '#6366f1'
  };
  const normalized = colorName.toLowerCase().trim();
  if (colorMap[normalized]) return colorMap[normalized];
  for (const [key, value] of Object.entries(colorMap)) {
    if (normalized.includes(key)) return value;
  }
  return '#8884d8';
}

const getYearMonth = (dateStr: string) => {
  if (!dateStr) return { year: '', month: '' };
  // Handle DD-MM-YYYY, YYYY-MM-DD, DD/MM/YYYY etc.
  const parts = dateStr.split(/[-/]/);
  if (parts.length < 3) return { year: '', month: '' };

  let year = '', month = '';
  // Check if year is first or last
  if (parts[0].length === 4) {
    year = parts[0];
    month = parts[1];
  } else if (parts[2].length === 4) {
    year = parts[2];
    month = parts[1];
  }
  return { year, month: month.padStart(2, '0') };
}

export function Dashboard() {
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0])
  const [weekStartDate, setWeekStartDate] = useState(
    new Date(new Date().setDate(new Date().getDate() - new Date().getDay())).toISOString().split('T')[0]
  )

  const [weightStats, setWeightStats] = useState({
    dayShift: 0,
    nightShift: 0,
    dailyTotal: 0,
    weeklyTotal: 0,
  })

  const [enquiryStats, setEnquiryStats] = useState({
    proceeding: 0,
    pending: 0,
    onHold: 0,
    cancelled: 0
  })

  const [yesterdayData, setYesterdayData] = useState<any>(null)
  const [previousWeekData, setPreviousWeekData] = useState<any>(null)

  const [processDistribution, setProcessDistribution] = useState<ProcessDistribution[]>([])
  const [machineUtilization, setMachineUtilization] = useState<MachineUtilization[]>([])
  const [entries, setEntries] = useState<DyeingEntry[]>([])
  const [selectedYear, setSelectedYear] = useState<string>('')
  const [selectedMonth, setSelectedMonth] = useState<string>('')
  const [availableMonths, setAvailableMonths] = useState<string[]>([])
  const [availableYears, setAvailableYears] = useState<string[]>([])
  const [availableMonthsForYear, setAvailableMonthsForYear] = useState<string[]>([])

  const [allEntries, setAllEntries] = useState<DyeingEntry[]>([])

  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const [chartsLoading, setChartsLoading] = useState(false)

  const [selectedCustomerForColorChart, setSelectedCustomerForColorChart] = useState<string>('')
  const [activeTab, setActiveTab] = useState<'daily' | 'monthly'>('daily')
  const [showAllCustomers, setShowAllCustomers] = useState(false)

  const [chartDateRange, setChartDateRange] = useState<'7days' | '30days' | 'custom'>('7days')
  const [customStartDate, setCustomStartDate] = useState<string>('')
  const [customEndDate, setCustomEndDate] = useState<string>('')
  const [dailyWeightData, setDailyWeightData] = useState<Array<{ date: string, weight: number }>>([])

  const [monthlyWeightData, setMonthlyWeightData] = useState<Array<{ month: string, weight: number }>>([])
  const [monthlyChartYear, setMonthlyChartYear] = useState<string>('')

  // Single source of truth for entries fetching
  const loadAllEntries = async () => {
    try {
      setChartsLoading(true)
      const data = await fetchEntries()
      setAllEntries(data)

      // Calculate derived info that doesn't depend on other state
      const years = new Set<string>()
      const months = new Set<string>()
      data.forEach((e: any) => {
        const { year, month } = getYearMonth(e.date);
        if (year) {
          years.add(year);
          months.add(`${year}-${month}`);
        }
      })

      const sortedYears = Array.from(years).sort().reverse()
      setAvailableYears(sortedYears)
      setAvailableMonths(Array.from(months).sort().reverse())

      const cy = new Date().getFullYear().toString()
      if (!selectedYear) {
        setSelectedYear(sortedYears.includes(cy) ? cy : sortedYears[0] || cy)
      }
      if (sortedYears.length === 0) setAvailableYears([cy])

    } catch (err) {
      console.error('Failed to fetch dashboard entries:', err)
    } finally {
      setChartsLoading(false)
    }
  }

  useEffect(() => {
    if (isAuthenticated) {
      loadAllEntries()
      loadEnquiryStats()
    }
  }, [isAuthenticated])

  // Calculate weight stats when primary dates change
  useEffect(() => {
    if (allEntries.length > 0) {
      processWeightStats()
    }
  }, [allEntries, selectedDate, weekStartDate])

  // Calculate daily chart when range changes (Zero API calls)
  useEffect(() => {
    if (allEntries.length > 0) {
      processDailyWeightChart()
    }
  }, [allEntries, chartDateRange, customStartDate, customEndDate])

  // Filter entries and fetch analytics (Minimal API calls)
  useEffect(() => {
    if (allEntries.length > 0) {
      processFilteredEntries()
    }
  }, [allEntries, selectedYear, selectedMonth, activeTab])

  // Monthly breakdown
  useEffect(() => {
    if (allEntries.length > 0 && activeTab === 'monthly') {
      processMonthlyWeightData()
    }
  }, [allEntries, monthlyChartYear, activeTab])

  const customerWeights = useMemo(() => {
    const weights: Record<string, number> = {}
    allEntries.forEach(entry => {
      if (!entry.customer || !entry.weight) return
      const weightNum = parseFloat(entry.weight.toString().replace(/[^0-9.]/g, '')) || 0
      weights[entry.customer] = (weights[entry.customer] || 0) + weightNum
    })
    return weights
  }, [allEntries])

  const topCustomers = useMemo(() => {
    return Object.entries(customerWeights)
      .map(([customer, weight]) => ({ customer, weight: parseFloat(weight.toFixed(2)) }))
      .sort((a, b) => b.weight - a.weight)
  }, [customerWeights])

  useEffect(() => {
    if (!monthlyChartYear) {
      const currentYear = new Date().getFullYear().toString()
      if (availableYears.length > 0) {
        setMonthlyChartYear(availableYears.includes(currentYear) ? currentYear : availableYears[0])
      } else {
        setMonthlyChartYear(currentYear)
      }
    }
  }, [availableYears, monthlyChartYear])

  const loadEnquiryStats = async () => {
    try {
      const [proceeding, pending, onHold, cancelled] = await Promise.all([
        enquiryService.count({ status: 0 }),
        enquiryService.count({ status: 1 }),
        enquiryService.count({ status: 2 }),
        enquiryService.count({ status: 3 })
      ])
      setEnquiryStats({ proceeding, pending, onHold, cancelled })
    } catch (err) {
      console.error('Failed to load enquiry stats:', err)
    }
  }

  const processWeightStats = () => {
    const dailyData = calculateDailyWeight(allEntries, selectedDate)
    const weeklyData = calculateWeeklyWeight(allEntries, weekStartDate)

    const yesterday = new Date(selectedDate)
    yesterday.setDate(yesterday.getDate() - 1)
    const yDateStr = yesterday.toISOString().split('T')[0]
    const yData = calculateDailyWeight(allEntries, yDateStr)
    setYesterdayData({ ...yData, date: yDateStr })

    const pWeek = new Date(weekStartDate)
    pWeek.setDate(pWeek.getDate() - 7)
    const pWeekStr = pWeek.toISOString().split('T')[0]
    const pwData = calculateWeeklyWeight(allEntries, pWeekStr)
    setPreviousWeekData({ totalWeight: pwData.totalWeight, weekStartDate: pWeekStr })

    setWeightStats({
      dayShift: parseFloat((dailyData.dayShiftWeight || 0).toFixed(2)),
      nightShift: parseFloat((dailyData.nightShiftWeight || 0).toFixed(2)),
      dailyTotal: parseFloat((dailyData.totalWeight || 0).toFixed(2)),
      weeklyTotal: parseFloat((weeklyData.totalWeight || 0).toFixed(2)),
    })
  }

  const processFilteredEntries = async () => {
    const filtered = (selectedYear && selectedMonth)
      ? allEntries.filter(e => {
        const { year: eYear, month: eMonth } = getYearMonth(e.date);
        return eYear === selectedYear && eMonth === selectedMonth.padStart(2, '0');
      })
      : allEntries;

    setEntries(filtered)

    const monthStr = (selectedYear && selectedMonth) ? `${selectedYear}-${selectedMonth.padStart(2, '0')}` : undefined;
    if (!selectedCustomerForColorChart && filtered.length > 0) {
      const custs = Array.from(new Set(filtered.map(e => e.customer).filter(Boolean)))
      if (custs.length > 0) setSelectedCustomerForColorChart(custs[0])
    }

    // Process analytics data
    try {
      setProcessDistribution(await fetchProcessDistribution(monthStr ? [monthStr] : undefined))
      setMachineUtilization(await fetchMachineUtilization(activeTab === 'monthly' && monthStr ? [monthStr] : undefined))
    } catch (err) {
      console.error('Failed to load analytics data:', err)
    }
  }

  const processMonthlyWeightData = () => {
    if (!monthlyChartYear) return
    const yrEntries = allEntries.filter(e => getYearMonth(e.date).year === monthlyChartYear)

    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    setMonthlyWeightData(months.map((name, i) => {
      const targetMonth = (i + 1).toString().padStart(2, '0');
      const weight = yrEntries
        .filter(e => getYearMonth(e.date).month === targetMonth)
        .reduce((s, e) => s + (parseFloat(e.weight?.toString()) || 0), 0)
      return { month: name, weight: parseFloat(weight.toFixed(2)) }
    }))
  }

  const processDailyWeightChart = () => {
    let start: Date, end = new Date()
    if (chartDateRange === '7days') (start = new Date()).setDate(start.getDate() - 7)
    else if (chartDateRange === '30days') (start = new Date()).setDate(start.getDate() - 30)
    else if (customStartDate && customEndDate) { start = new Date(customStartDate); end = new Date(customEndDate) }
    else return

    const dates = []
    let d = new Date(start)
    while (d <= end) { dates.push(d.toISOString().split('T')[0]); d.setDate(d.getDate() + 1) }

    const data = dates.map(date => {
      const res = calculateDailyWeight(allEntries, date)
      return { date, weight: parseFloat(res.totalWeight.toFixed(2)) }
    })
    setDailyWeightData(data)
  }

  // Effect to sync selectedCustomerForColorChart when entries change
  useEffect(() => {
    if (entries.length > 0 && topCustomers.length > 0) {
      if (!selectedCustomerForColorChart || !topCustomers.find(c => c.customer === selectedCustomerForColorChart)) {
        setSelectedCustomerForColorChart(topCustomers[0].customer)
      }
    }
  }, [entries, topCustomers])

  const customerColorData = useMemo(() => {
    if (!selectedCustomerForColorChart) return []
    const map: Record<string, number> = {}
    entries.filter(e => e.customer === selectedCustomerForColorChart).forEach(e => {
      if (!e.color || !e.weight) return
      map[e.color] = (map[e.color] || 0) + (parseFloat(e.weight.toString()) || 0)
    })
    return Object.entries(map).map(([name, weight]) => ({ name, weight: parseFloat(weight.toFixed(2)) })).sort((a, b) => b.weight - a.weight)
  }, [entries, selectedCustomerForColorChart])

  if (authLoading) {
    return <div className="flex items-center justify-center min-h-[400px]"><LoadingSpinner /></div>
  }

  if (!isAuthenticated) {
    return (
      <div className="p-8 text-center text-gray-500">
        Please log in to view the dashboard.
      </div>
    )
  }

  return (
    <div className="w-full pb-6">
      <Header
        title="Ganapathy Process"
        breadcrumbs={[{ label: 'Dyeing' }, { label: 'Dashboard', active: true }]}
        showSearch={false}
        toolbarBeforeSearch={
          <div className="header-dashboard-toolbar">
            <div
              className="tab-switcher"
              style={{ display: 'flex', background: '#f1f5f9', padding: '2px', borderRadius: '6px', border: '1px solid #e2e8f0' }}
            >
              <button
                type="button"
                className={`tab-btn ${activeTab === 'daily' ? 'active' : ''}`}
                onClick={() => setActiveTab('daily')}
                style={{
                  padding: '3px 10px',
                  borderRadius: '4px',
                  fontSize: '11px',
                  lineHeight: 1.25,
                  border: 'none',
                  background: activeTab === 'daily' ? 'var(--app-primary-surface-gradient)' : 'transparent',
                  color: activeTab === 'daily' ? '#fff' : '#64748b',
                  fontWeight: 600,
                  cursor: 'pointer',
                  boxShadow: activeTab === 'daily' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                  transition: 'all 0.2s',
                }}
              >
                Daily View
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'monthly' ? 'active' : ''}`}
                onClick={() => setActiveTab('monthly')}
                style={{
                  padding: '3px 10px',
                  borderRadius: '4px',
                  fontSize: '11px',
                  lineHeight: 1.25,
                  border: 'none',
                  background: activeTab === 'monthly' ? 'var(--app-primary-surface-gradient)' : 'transparent',
                  color: activeTab === 'monthly' ? '#fff' : '#64748b',
                  fontWeight: 600,
                  cursor: 'pointer',
                  boxShadow: activeTab === 'monthly' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                  transition: 'all 0.2s',
                }}
              >
                Monthly Analytics
              </button>
            </div>
            <div className="header-date-controls">
              <div className="header-date-control">
                <span className="header-date-control-label">
                  <Calendar className="text-gray-400 shrink-0" size={12} aria-hidden />
                  Daily Statistics Date
                </span>
                <input
                  type="date"
                  className="form-input header-date-input"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  aria-label="Daily statistics date"
                />
              </div>
              <div className="header-date-control">
                <span className="header-date-control-label">
                  <Calendar className="text-gray-400 shrink-0" size={12} aria-hidden />
                  Week Start Date
                </span>
                <input
                  type="date"
                  className="form-input header-date-input"
                  value={weekStartDate}
                  onChange={(e) => setWeekStartDate(e.target.value)}
                  aria-label="Week start date"
                  title={`Week ends: ${new Date(new Date(weekStartDate).setDate(new Date(weekStartDate).getDate() + 6)).toLocaleDateString()}`}
                />
              </div>
            </div>
          </div>
        }
      />
      <div className="page-content page-content--dyeing-dashboard">
        {/* Unified Dashboard Container */}
        <div className="dashboard-wrapper">

          {/* Enquiry Stats Grid */}
          <div className="stat-cards-grid" style={{ marginBottom: '24px' }}>
            <StatCard
              label="Proceeding Enquiries"
              value={enquiryStats.proceeding}
              icon={<CheckCircle size={24} className="text-green-500" />}
            />
            <StatCard
              label="Pending Enquiries"
              value={enquiryStats.pending}
              icon={<Clock size={24} className="text-blue-500" />}
            />
            <StatCard
              label="On Hold Enquiries"
              value={enquiryStats.onHold}
              icon={<PauseCircle size={24} className="text-yellow-500" />}
            />
            <StatCard
              label="Cancelled Enquiries"
              value={enquiryStats.cancelled}
              icon={<XCircle size={24} className="text-red-500" />}
            />
          </div>

          {/* Weight Stats Grid — colored chrome: .dashboard-weight-stats in index.css */}
          <div className="stat-cards-grid dashboard-weight-stats">
            <WeightStatCard
              title="Day Shift Weight"
              subtitle={`Date: ${new Date(selectedDate).toLocaleDateString()}`}
              value={`${weightStats.dayShift.toFixed(2)} kg`}
              icon={Sun}
              color="yellow-500"
              loading={chartsLoading}
              variance={yesterdayData && yesterdayData.dayShiftWeight > 0 ? {
                value: ((weightStats.dayShift - yesterdayData.dayShiftWeight) / yesterdayData.dayShiftWeight) * 100,
                label: `vs ${new Date(yesterdayData.date).toLocaleDateString()}`
              } : null}
            />
            <WeightStatCard
              title="Night Shift Weight"
              subtitle={`Date: ${new Date(selectedDate).toLocaleDateString()}`}
              value={`${weightStats.nightShift.toFixed(2)} kg`}
              icon={Moon}
              color="indigo-500"
              loading={chartsLoading}
              variance={yesterdayData && yesterdayData.nightShiftWeight > 0 ? {
                value: ((weightStats.nightShift - yesterdayData.nightShiftWeight) / yesterdayData.nightShiftWeight) * 100,
                label: `vs ${new Date(yesterdayData.date).toLocaleDateString()}`
              } : null}
            />
            <WeightStatCard
              title="Daily Total Weight"
              subtitle={`Date: ${new Date(selectedDate).toLocaleDateString()}`}
              value={`${weightStats.dailyTotal.toFixed(2)} kg`}
              icon={Weight}
              color="green-500"
              loading={chartsLoading}
              variance={yesterdayData && yesterdayData.totalWeight > 0 ? {
                value: ((weightStats.dailyTotal - yesterdayData.totalWeight) / yesterdayData.totalWeight) * 100,
                label: `vs ${new Date(yesterdayData.date).toLocaleDateString()}`
              } : null}
            />
            <WeightStatCard
              title="Weekly Total Weight"
              subtitle={`Week of ${new Date(weekStartDate).toLocaleDateString()}`}
              value={`${weightStats.weeklyTotal.toFixed(2)} kg`}
              icon={BarChart3}
              color="blue-500"
              loading={chartsLoading}
              variance={previousWeekData && previousWeekData.totalWeight > 0 ? {
                value: ((weightStats.weeklyTotal - previousWeekData.totalWeight) / previousWeekData.totalWeight) * 100,
                label: `vs ${new Date(previousWeekData.weekStartDate).toLocaleDateString()}`
              } : null}
            />
          </div>



          {activeTab === 'daily' && (
            <div className="dashboard-section">
              <div className="chart-controls-row">
                <h3 style={{ fontSize: '18px', fontWeight: 600, color: '#1a1a2e' }}>Daily Total Weight Trend</h3>
                <div className="range-picker-box">
                  <button
                    onClick={() => setChartDateRange('7days')}
                    className={cn("range-btn", chartDateRange === '7days' && "active")}
                  >
                    Last 7 Days
                  </button>
                  <button
                    onClick={() => setChartDateRange('30days')}
                    className={cn("range-btn", chartDateRange === '30days' && "active")}
                  >
                    Last 30 Days
                  </button>
                  <button
                    onClick={() => setChartDateRange('custom')}
                    className={cn("range-btn", chartDateRange === 'custom' && "active")}
                  >
                    Custom Range
                  </button>
                </div>
              </div>

              {chartDateRange === 'custom' && (
                <div className="grid grid-cols-2 gap-4 mb-6 p-4 bg-gray-50 rounded-lg">
                  <div className="form-group">
                    <label className="form-label" style={{ marginBottom: '8px', display: 'block' }}>Start Date</label>
                    <input type="date" className="form-input" style={{ width: '100%' }} value={customStartDate} onChange={(e) => setCustomStartDate(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label" style={{ marginBottom: '8px', display: 'block' }}>End Date</label>
                    <input type="date" className="form-input" style={{ width: '100%' }} value={customEndDate} onChange={(e) => setCustomEndDate(e.target.value)} />
                  </div>
                </div>
              )}

              {chartsLoading ? (
                <div className="flex items-center justify-center h-64"><LoadingSpinner /></div>
              ) : dailyWeightData.length === 0 ? (
                <div className="text-center py-20 text-gray-500 italic">No data available for the selected period</div>
              ) : (
                <div style={{ width: '100%', height: 350 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={dailyWeightData} margin={{ top: 2, right: 30, left: 10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={true} stroke="#f3f4f6" />
                      <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#9ca3af' }} tickFormatter={(val) => new Date(val).toLocaleDateString("en-US", { month: "short", day: "numeric" })} />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 12, fill: '#9ca3af' }}
                        label={{ value: 'Weight (kg)', angle: -90, position: 'insideLeft', style: { textAnchor: 'middle', fill: '#9ca3af', fontSize: '11px', fontWeight: 500 } }}
                      />
                      <Tooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }} />
                      <Line type="monotone" dataKey="weight" stroke="#3b82f6" strokeWidth={3} dot={{ r: 4, fill: '#3b82f6', strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 6 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}

          {activeTab === 'monthly' && (
            <React.Fragment>
              <div className="dashboard-section">
                <div className="chart-controls-row">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-blue-50 rounded-full"><TrendingUp size={20} className="text-blue-600" /></div>
                    <h3 style={{ fontSize: '18px', fontWeight: 600, margin: 0 }}>Monthly Performance</h3>
                  </div>
                  <div className="flex items-center gap-3">
                    <select className="form-select" value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)} style={{ width: '100px', padding: '4px 8px' }}>
                      {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                    <select className="form-select" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} style={{ width: '120px', padding: '4px 8px' }}>
                      {availableMonthsForYear.map(m => {
                        const name = new Date(2000, parseInt(m) - 1, 1).toLocaleString('default', { month: 'long' });
                        return <option key={m} value={m}>{name}</option>
                      })}
                    </select>
                  </div>
                </div>

                <div className="mb-10" style={{ padding: '0 10px' }}>
                  <div style={{ width: '100%', height: 320 }}>
                    {chartsLoading ? (
                      <div className="flex items-center justify-center h-full"><LoadingSpinner /></div>
                    ) : monthlyWeightData.length === 0 ? (
                      <div className="text-center py-20 text-gray-500 italic">No data available for the selected year</div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%" key={`${activeTab}-${monthlyChartYear}-${monthlyWeightData.length}`}>
                        <LineChart data={monthlyWeightData} margin={{ top: 2, right: 30, left: 10, bottom: 20 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={true} stroke="#f3f4f6" />
                          <XAxis
                            dataKey="month"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fontSize: 12, fill: '#64748b' }}
                          />
                          <YAxis
                            axisLine={false}
                            tickLine={false}
                            tick={{ fontSize: 12, fill: '#64748b' }}
                            label={{ value: 'Weight (kg)', angle: -90, position: 'insideLeft', style: { textAnchor: 'middle', fill: '#64748b', fontSize: '11px', fontWeight: 500 } }}
                          />
                          <Tooltip
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
                          />
                          <Line
                            type="monotone"
                            dataKey="weight"
                            stroke="#10b981"
                            strokeWidth={3}
                            dot={{ r: 4, fill: '#10b981', strokeWidth: 2, stroke: '#fff' }}
                            activeDot={{ r: 6, strokeWidth: 0 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  {/* Process Distribution */}
                  <div>
                    <h4 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                      <FlaskConical size={14} /> Process Distribution
                    </h4>
                    <div style={{ width: '100%', height: 280 }}>
                      {chartsLoading ? (
                        <div className="flex items-center justify-center h-full"><LoadingSpinner /></div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={processDistribution}
                              cx="50%" cy="50%" innerRadius={60} outerRadius={90} paddingAngle={5}
                              dataKey="totalWeight" nameKey="process"
                            >
                              {processDistribution.map((_, index) => <Cell key={`cell-${index}`} fill={getPieColorForIndex(index)} />)}
                            </Pie>
                            <Tooltip />
                          </PieChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </div>

                  {/* Customer Distribution */}
                  <div style={{ padding: '0 5px' }}>
                    <h4 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                      <BarChart3 size={14} /> Color Trends
                    </h4>
                    <div className="mb-4">
                      <select
                        className="form-select w-full"
                        value={selectedCustomerForColorChart}
                        onChange={(e) => setSelectedCustomerForColorChart(e.target.value)}
                        style={{ background: '#f8fafc' }}
                      >
                        <option value="">Select Customer</option>
                        {topCustomers.map(c => <option key={c.customer} value={c.customer}>{c.customer}</option>)}
                      </select>
                    </div>
                    <div style={{ width: '100%', height: 220 }}>
                      {chartsLoading ? (
                        <div className="flex items-center justify-center h-full"><LoadingSpinner /></div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={customerColorData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                            <Tooltip
                              cursor={{ fill: '#f1f5f9' }}
                              contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }}
                            />
                            <Bar dataKey="weight" radius={[4, 4, 0, 0]} barSize={30}>
                              {customerColorData.map((entry, index) => <Cell key={`cell-${index}`} fill={getColorHex(entry.name)} />)}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-10">
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="text-sm font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                      <Activity size={14} /> Machine Utilization
                    </h4>
                    <button
                      className="btn btn-sm btn-outline"
                      onClick={() => setShowAllCustomers(!showAllCustomers)}
                    >
                      {showAllCustomers ? "Top 10 Customers" : "All Customers"}
                    </button>
                  </div>
                  <div className="table-container" style={{ position: 'relative', minHeight: '200px' }}>
                    {chartsLoading && (
                      <div style={{ position: 'absolute', inset: 0, background: 'rgba(255,255,255,0.6)', zIndex: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <LoadingSpinner />
                      </div>
                    )}
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Machine</th>
                          <th className="text-right">Weight (kg)</th>
                          <th className="text-right">Running (hrs)</th>
                          <th className="text-right">Idle (hrs)</th>
                          <th className="text-right">Utilization %</th>
                        </tr>
                      </thead>
                      <tbody>
                        {machineUtilization.length === 0 ? (
                          <tr><td colSpan={5} className="text-center py-4 text-gray-400 italic">No machine data available</td></tr>
                        ) : (
                          machineUtilization.map((item) => (
                            <tr key={item.machine}>
                              <td className="font-medium">{item.machine}</td>
                              <td className="text-right">{item.totalWeight?.toFixed(1)}</td>
                              <td className="text-right">{item.totalRunningTime?.toFixed(1)}</td>
                              <td className="text-right">{item.totalIdleTime?.toFixed(1)}</td>
                              <td className="text-right font-bold" style={{ color: (item.utilizationPercentage || 0) > 80 ? '#10b981' : (item.utilizationPercentage || 0) > 50 ? '#f59e0b' : '#ef4444' }}>
                                {item.utilizationPercentage?.toFixed(1)}%
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </React.Fragment>
          )}
        </div>
      </div>
    </div>
  )
}
