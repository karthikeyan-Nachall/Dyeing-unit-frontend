import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SmartChartType } from '@/api/smartChartsClient';

const PIE_COLORS = ['#1f6f78', '#3baea0', '#118a7e', '#d97706', '#dc2626', '#64748b'];

export type SmartChartRendererProps = {
  type: SmartChartType;
  title: string;
  xKey: string;
  yKey: string;
  data: Record<string, unknown>[];
  height?: number;
};

function coerceNumber(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function normalizeRows(data: Record<string, unknown>[], xKey: string, yKey: string) {
  return data.map((row) => ({
    ...row,
    [xKey]: row[xKey] == null ? '' : String(row[xKey]),
    [yKey]: coerceNumber(row[yKey]),
  }));
}

export function SmartChartRenderer({ type, title, xKey, yKey, data, height = 320 }: SmartChartRendererProps) {
  const rows = normalizeRows(data, xKey, yKey);

  if (rows.length === 0) {
    return (
      <div className="smart-chart-empty" role="status">
        No data for this chart.
      </div>
    );
  }

  if (type === 'pie') {
    return (
      <div className="smart-chart-wrap">
        <h3 className="smart-chart-title">{title}</h3>
        <ResponsiveContainer width="100%" height={height}>
          <PieChart>
            <Pie
              data={rows}
              dataKey={yKey}
              nameKey={xKey}
              cx="50%"
              cy="50%"
              outerRadius={Math.min(height * 0.32, 120)}
              label={(props: { name?: string; percent?: number }) =>
                `${props.name ?? ''}: ${(((props.percent ?? 0) as number) * 100).toFixed(0)}%`
              }
            >
              {rows.map((_, i) => (
                <Cell key={String(i)} fill={PIE_COLORS[i % PIE_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (type === 'line') {
    return (
      <div className="smart-chart-wrap">
        <h3 className="smart-chart-title">{title}</h3>
        <ResponsiveContainer width="100%" height={height}>
          <LineChart data={rows} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey={xKey} tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 12 }} />
            <Tooltip />
            <Legend />
            <Line type="monotone" dataKey={yKey} stroke="#1f6f78" strokeWidth={2} dot={false} name={yKey} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div className="smart-chart-wrap">
      <h3 className="smart-chart-title">{title}</h3>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={rows} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey={xKey} tick={{ fontSize: 12 }} />
          <YAxis tick={{ fontSize: 12 }} />
          <Tooltip />
          <Legend />
          <Bar dataKey={yKey} fill="#1f6f78" name={yKey} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
