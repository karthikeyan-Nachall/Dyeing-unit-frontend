import { fetchEntries } from './dyeingApi';

export interface ProcessDistribution {
  process: string;
  totalWeight: number;
}

export interface MachineUtilization {
  machine: string;
  totalWeight: number;
  totalRunningTime: number;
  totalIdleTime: number;
  utilizationPercentage: number;
}

export function normalizeDate(dateStr: string): string {
  if (!dateStr) return '';
  
  // Handle ISO strings (e.g. from backend) to correct timezone offset difference
  if (dateStr.includes('T')) {
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
  }
  
  const parts = dateStr.split(/[-/]/);
  if (parts.length < 3) return dateStr;
  
  let year = '', month = '', day = '';
  if (parts[0].length === 4) {
    year = parts[0];
    month = parts[1];
    day = parts[2];
  } else if (parts[2].length === 4) {
    year = parts[2];
    month = parts[1];
    day = parts[0];
  } else {
    return dateStr;
  }
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

export const calculateDailyWeight = (entries: any[], date: string) => {
  const dayEntries = entries.filter(e => normalizeDate(e.date) === date);
  
  let dayShiftWeight = 0;
  let nightShiftWeight = 0;
  
  dayEntries.forEach(e => {
    const weight = parseFloat(e.weight) || 0;
    const hour = parseInt(e.loadingTime?.split(':')[0] || '12');
    if (hour >= 6 && hour < 18) {
      dayShiftWeight += weight;
    } else {
      nightShiftWeight += weight;
    }
  });

  return {
    dayShiftWeight,
    nightShiftWeight,
    totalWeight: dayShiftWeight + nightShiftWeight
  };
};

export const fetchDailyWeight = async (date: string) => {
  const entries = await fetchEntries();
  return calculateDailyWeight(entries, date);
};

export const calculateWeeklyWeight = (entries: any[], startDate: string) => {
  const start = new Date(startDate);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  
  const weekEntries = entries.filter(e => {
    const dbDateStr = normalizeDate(e.date);
    if (!dbDateStr) return false;
    const d = new Date(dbDateStr);
    return d >= start && d <= end;
  });
  
  const totalWeight = weekEntries.reduce((sum, e) => sum + (parseFloat(e.weight) || 0), 0);
  return { totalWeight };
};

export const fetchWeeklyWeight = async (startDate: string) => {
  const entries = await fetchEntries();
  return calculateWeeklyWeight(entries, startDate);
};

export const fetchProcessDistribution = async (months?: string[]): Promise<ProcessDistribution[]> => {
  const entries = await fetchEntries();
  const filtered = months 
    ? entries.filter(e => months.some(m => normalizeDate(e.date).startsWith(m)))
    : entries;
    
  const distribution: Record<string, number> = {};
  filtered.forEach(e => {
    const processes = e.process.split('+');
    processes.forEach(p => {
      const name = p.trim();
      if (!name) return;
      distribution[name] = (distribution[name] || 0) + (parseFloat(e.weight) || 0);
    });
  });
  
  return Object.entries(distribution).map(([process, totalWeight]) => ({
    process,
    totalWeight
  }));
};

export const fetchMachineUtilization = async (months?: string[]): Promise<MachineUtilization[]> => {
  const entries = await fetchEntries();
  const filtered = months 
    ? entries.filter(e => months.some(m => e.date.startsWith(m)))
    : entries;
    
  const machines: Record<string, { weight: number, time: number }> = {};
  filtered.forEach(e => {
    if (!e.machine) return;
    if (!machines[e.machine]) machines[e.machine] = { weight: 0, time: 0 };
    machines[e.machine].weight += parseFloat(e.weight) || 0;
    machines[e.machine].time += parseFloat(e.totalHours) || 0;
  });
  
  return Object.entries(machines).map(([machine, stats]) => {
    const totalPossibleHours = 12 * 30; // Mock 12h * 30 days
    const running = stats.time;
    const idle = Math.max(0, totalPossibleHours - running);
    return {
      machine,
      totalWeight: stats.weight,
      totalRunningTime: running,
      totalIdleTime: idle,
      utilizationPercentage: (running / totalPossibleHours) * 100
    };
  });
};
