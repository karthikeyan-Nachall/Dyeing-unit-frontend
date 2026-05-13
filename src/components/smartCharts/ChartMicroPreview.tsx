import type { ReactNode } from 'react';
import type { SmartChartType } from '@/api/smartChartsClient';

const C1 = '#1f6f78';
const C2 = '#3bae9f';
const C3 = '#7ec4b8';
const AXIS = '#94a3b8';
const NEG = '#c45c5c';

type SvgProps = { className?: string };

function SvgFrame({ children, className }: SvgProps & { children: ReactNode }) {
  return (
    <svg
      className={className}
      viewBox="0 0 40 28"
      width={36}
      height={25}
      aria-hidden
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Vertical category bars (default “bar chart”). */
function BarsVertical() {
  return (
    <SvgFrame>
      <line x1="3" y1="24" x2="37" y2="24" stroke={AXIS} strokeWidth="0.75" />
      <rect x="5" y="14" width="6" height="10" fill={C1} rx="1" />
      <rect x="14" y="9" width="6" height="15" fill={C1} rx="1" />
      <rect x="23" y="12" width="6" height="12" fill={C1} rx="1" />
      <rect x="32" y="6" width="5" height="18" fill={C2} rx="1" />
    </SvgFrame>
  );
}

/** Horizontal bars (“Horizontal bars” preset). */
function BarsHorizontal() {
  return (
    <SvgFrame>
      <line x1="4" y1="4" x2="4" y2="24" stroke={AXIS} strokeWidth="0.75" />
      <rect x="6" y="5" width="22" height="5" fill={C1} rx="1" />
      <rect x="6" y="12" width="30" height="5" fill={C1} rx="1" />
      <rect x="6" y="19" width="18" height="5" fill={C2} rx="1" />
    </SvgFrame>
  );
}

function BarsStacked() {
  return (
    <SvgFrame>
      <line x1="3" y1="24" x2="37" y2="24" stroke={AXIS} strokeWidth="0.75" />
      <rect x="7" y="10" width="8" height="14" fill={C1} rx="1" />
      <rect x="9" y="6" width="4" height="6" fill={C3} rx="0.5" />
      <rect x="9" y="2" width="4" height="6" fill={C2} rx="0.5" />
      <rect x="22" y="14" width="8" height="10" fill={C1} rx="1" />
      <rect x="24" y="8" width="4" height="8" fill={C2} rx="0.5" />
      <rect x="24" y="4" width="4" height="6" fill={C3} rx="0.5" />
    </SvgFrame>
  );
}

function BarsMixSign() {
  return (
    <SvgFrame>
      <line x1="3" y1="14" x2="37" y2="14" stroke={AXIS} strokeWidth="0.75" />
      <rect x="6" y="14" width="6" height="8" fill={NEG} rx="1" />
      <rect x="15" y="6" width="6" height="8" fill={C1} rx="1" />
      <rect x="24" y="14" width="6" height="9" fill={NEG} rx="1" />
      <rect x="33" y="4" width="5" height="10" fill={C1} rx="1" />
    </SvgFrame>
  );
}

function BarsGrouped() {
  return (
    <SvgFrame>
      <line x1="3" y1="24" x2="37" y2="24" stroke={AXIS} strokeWidth="0.75" />
      <rect x="5" y="12" width="4" height="12" fill={C1} rx="0.5" />
      <rect x="10" y="15" width="4" height="9" fill={C2} rx="0.5" />
      <rect x="18" y="8" width="4" height="16" fill={C1} rx="0.5" />
      <rect x="23" y="11" width="4" height="13" fill={C2} rx="0.5" />
      <rect x="31" y="10" width="4" height="14" fill={C1} rx="0.5" />
      <rect x="36" y="13" width="3" height="11" fill={C2} rx="0.5" />
    </SvgFrame>
  );
}

function BarsTiny() {
  return (
    <SvgFrame>
      <line x1="3" y1="24" x2="37" y2="24" stroke={AXIS} strokeWidth="0.75" />
      <rect x="6" y="16" width="3" height="8" fill={C1} rx="0.5" />
      <rect x="12" y="12" width="3" height="12" fill={C1} rx="0.5" />
      <rect x="18" y="14" width="3" height="10" fill={C1} rx="0.5" />
      <rect x="24" y="10" width="3" height="14" fill={C1} rx="0.5" />
      <rect x="30" y="18" width="3" height="6" fill={C2} rx="0.5" />
    </SvgFrame>
  );
}

function LineSimple({ dashed }: { dashed?: boolean }) {
  return (
    <SvgFrame>
      <line x1="3" y1="24" x2="37" y2="24" stroke={AXIS} strokeWidth="0.75" />
      <path
        d="M 4 18 L 12 8 L 20 14 L 28 6 L 36 12"
        fill="none"
        stroke={C1}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={dashed ? '3 2' : undefined}
      />
      <circle cx="4" cy="18" r="1.5" fill={C2} />
      <circle cx="36" cy="12" r="1.5" fill={C2} />
    </SvgFrame>
  );
}

function LineTwoSeries() {
  return (
    <SvgFrame>
      <line x1="3" y1="24" x2="37" y2="24" stroke={AXIS} strokeWidth="0.75" />
      <path
        d="M 4 16 L 14 10 L 24 14 L 36 8"
        fill="none"
        stroke={C1}
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <path
        d="M 4 20 L 14 18 L 24 8 L 36 16"
        fill="none"
        stroke={C2}
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeDasharray="2 2"
      />
    </SvgFrame>
  );
}

function LineVertical() {
  return (
    <SvgFrame>
      <line x1="6" y1="3" x2="6" y2="25" stroke={AXIS} strokeWidth="0.75" />
      <path
        d="M 8 20 L 14 8 L 20 16 L 26 6 L 32 18 L 36 10"
        fill="none"
        stroke={C1}
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </SvgFrame>
  );
}

function AreaSimple({ stacked }: { stacked?: boolean }) {
  if (stacked) {
    return (
      <SvgFrame>
        <path d="M 4 22 L 10 16 L 16 18 L 22 10 L 28 14 L 36 8 L 36 24 L 4 24 Z" fill={C3} opacity={0.9} />
        <path d="M 4 22 L 10 18 L 16 20 L 22 14 L 28 17 L 36 12 L 36 24 L 4 24 Z" fill={C2} opacity={0.95} />
        <path d="M 4 22 L 10 20 L 16 22 L 22 18 L 28 20 L 36 16 L 36 24 L 4 24 Z" fill={C1} />
        <path
          d="M 4 22 L 10 20 L 16 22 L 22 18 L 28 20 L 36 16"
          fill="none"
          stroke={C1}
          strokeWidth="1"
        />
      </SvgFrame>
    );
  }
  return (
    <SvgFrame>
      <path d="M 4 20 L 12 10 L 20 16 L 28 8 L 36 14 L 36 24 L 4 24 Z" fill={C2} opacity={0.35} />
      <path
        d="M 4 20 L 12 10 L 20 16 L 28 8 L 36 14"
        fill="none"
        stroke={C1}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </SvgFrame>
  );
}

/** Full circular pie — three 120° slices; arcs meet so the outline is a true circle. */
function PieClassic() {
  const cx = 20;
  const cy = 14;
  const r = 9.25;
  /* Vertices on the circle at 90°, -30°, -150° (120° apart). */
  const pTop = { x: cx, y: cy - r };
  const pBr = { x: cx + r * Math.cos((-30 * Math.PI) / 180), y: cy - r * Math.sin((-30 * Math.PI) / 180) };
  const pBl = { x: cx + r * Math.cos((-150 * Math.PI) / 180), y: cy - r * Math.sin((-150 * Math.PI) / 180) };
  const fmt = (n: number) => n.toFixed(2);
  const tx = fmt(pTop.x);
  const ty = fmt(pTop.y);
  const brx = fmt(pBr.x);
  const bry = fmt(pBr.y);
  const blx = fmt(pBl.x);
  const bly = fmt(pBl.y);
  const rS = fmt(r);
  return (
    <SvgFrame>
      <path
        d={`M ${cx} ${cy} L ${tx} ${ty} A ${rS} ${rS} 0 0 1 ${brx} ${bry} Z`}
        fill={C1}
        stroke="#fff"
        strokeWidth="0.5"
        strokeLinejoin="miter"
      />
      <path
        d={`M ${cx} ${cy} L ${brx} ${bry} A ${rS} ${rS} 0 0 1 ${blx} ${bly} Z`}
        fill={C2}
        stroke="#fff"
        strokeWidth="0.5"
        strokeLinejoin="miter"
      />
      <path
        d={`M ${cx} ${cy} L ${blx} ${bly} A ${rS} ${rS} 0 0 1 ${tx} ${ty} Z`}
        fill={C3}
        stroke="#fff"
        strokeWidth="0.5"
        strokeLinejoin="miter"
      />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={AXIS} strokeWidth="0.35" opacity={0.65} />
    </SvgFrame>
  );
}

function PieDonut() {
  return (
    <SvgFrame>
      <circle cx="20" cy="14" r="9" fill="none" stroke={C1} strokeWidth="6.5" />
      <circle
        cx="20"
        cy="14"
        r="9"
        fill="none"
        stroke={C2}
        strokeWidth="6.5"
        strokeDasharray="16 42"
        transform="rotate(-40 20 14)"
      />
      <circle
        cx="20"
        cy="14"
        r="9"
        fill="none"
        stroke={C3}
        strokeWidth="6.5"
        strokeDasharray="12 46"
        strokeDashoffset="-18"
        transform="rotate(95 20 14)"
      />
    </SvgFrame>
  );
}

/**
 * Straight-angle semi pie (Recharts-style: startAngle 180°, endAngle 0°).
 * Circle center sits on the flat diameter; only the upper semicircle is shown.
 * Matches reference: one fill tone, white slice borders only (no outer tick lines).
 */
function PieStraightAngle() {
  const cx = 20;
  const cy = 23.25;
  const R = 10.85;
  const steps = 6;
  const fill = '#9fd4cf';

  const theta = (k: number) => Math.PI - (k / steps) * Math.PI;
  const rim: { x: number; y: number }[] = [];
  for (let k = 0; k <= steps; k++) {
    const t = theta(k);
    rim.push({ x: cx + R * Math.cos(t), y: cy - R * Math.sin(t) });
  }

  const f = (n: number) => n.toFixed(2);
  const slices: string[] = [];
  for (let i = 0; i < steps; i++) {
    const p0 = rim[i]!;
    const p1 = rim[i + 1]!;
    slices.push(
      `M ${f(cx)} ${f(cy)} L ${f(p0.x)} ${f(p0.y)} A ${f(R)} ${f(R)} 0 0 1 ${f(p1.x)} ${f(p1.y)} Z`,
    );
  }

  return (
    <SvgFrame>
      {slices.map((d, i) => (
        <path
          key={`s-${i}`}
          d={d}
          fill={fill}
          stroke="#fff"
          strokeWidth="0.75"
          strokeLinejoin="miter"
        />
      ))}
    </SvgFrame>
  );
}

/** Pie with leader lines suggesting outside labels. */
function PieWithLabels() {
  const cx = 20;
  const cy = 14;
  const r = 8.5;
  return (
    <SvgFrame>
      <path d={`M ${cx} ${cy} L ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx + 7.5} ${cy - 3} Z`} fill={C1} />
      <path d={`M ${cx} ${cy} L ${cx + 7.5} ${cy - 3} A ${r} ${r} 0 0 1 ${cx - 5} ${cy + 6.5} Z`} fill={C2} />
      <path d={`M ${cx} ${cy} L ${cx - 5} ${cy + 6.5} A ${r} ${r} 0 0 1 ${cx} ${cy - r} Z`} fill={C3} />
      <line x1="22" y1="6" x2="30" y2="3" stroke={AXIS} strokeWidth="0.75" />
      <circle cx="31" cy="2.8" r="1" fill={C1} />
      <line x1="14" y1="19" x2="6" y2="24" stroke={AXIS} strokeWidth="0.75" />
      <circle cx="5" cy="25" r="1" fill={C2} />
    </SvgFrame>
  );
}

/** Gaps + rounded stroke caps between segments (rounded / separated pie look). */
function PieRoundedGaps() {
  return (
    <SvgFrame>
      <circle
        cx="20"
        cy="14"
        r="8.5"
        fill="none"
        stroke={C1}
        strokeWidth="5.5"
        strokeDasharray="15 9"
        strokeLinecap="round"
        transform="rotate(-90 20 14)"
      />
      <circle
        cx="20"
        cy="14"
        r="8.5"
        fill="none"
        stroke={C2}
        strokeWidth="5.5"
        strokeDasharray="12 12"
        strokeLinecap="round"
        strokeDashoffset="-18"
        transform="rotate(-90 20 14)"
      />
      <circle
        cx="20"
        cy="14"
        r="8.5"
        fill="none"
        stroke={C3}
        strokeWidth="5.5"
        strokeDasharray="10 14"
        strokeLinecap="round"
        strokeDashoffset="-32"
        transform="rotate(-90 20 14)"
      />
      <circle cx="20" cy="14" r="2.8" fill="#fff" />
    </SvgFrame>
  );
}

function ScatterSimple({ bubble }: { bubble?: boolean }) {
  return (
    <SvgFrame>
      <line x1="3" y1="24" x2="37" y2="24" stroke={AXIS} strokeWidth="0.75" />
      <line x1="4" y1="4" x2="4" y2="24" stroke={AXIS} strokeWidth="0.75" />
      <circle cx="10" cy="16" r={bubble ? 3.5 : 2} fill={C1} opacity={0.85} />
      <circle cx="18" cy="10" r={bubble ? 2.5 : 2} fill={C2} opacity={0.85} />
      <circle cx="26" cy="18" r={bubble ? 4 : 2} fill={C1} opacity={0.6} />
      <circle cx="32" cy="8" r={bubble ? 3 : 2} fill={C3} opacity={0.9} />
    </SvgFrame>
  );
}

/** Default composed: bars + area fill + line (line bar area). */
function ComposedLineBarArea() {
  return (
    <SvgFrame>
      <line x1="3" y1="24" x2="37" y2="24" stroke={AXIS} strokeWidth="0.75" />
      <path d="M 5 24 L 5 18 L 11 12 L 17 16 L 23 8 L 29 14 L 35 10 L 35 24 Z" fill={C3} opacity={0.45} />
      <rect x="5" y="15" width="5" height="9" fill={C2} opacity={0.55} rx="0.5" />
      <rect x="13" y="11" width="5" height="13" fill={C2} opacity={0.55} rx="0.5" />
      <rect x="21" y="17" width="5" height="7" fill={C2} opacity={0.55} rx="0.5" />
      <rect x="29" y="9" width="5" height="15" fill={C2} opacity={0.55} rx="0.5" />
      <path
        d="M 7 17 L 15 10 L 23 14 L 31 7"
        fill="none"
        stroke={C1}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </SvgFrame>
  );
}

/** Same series as bars and line — line passes through bar tops. */
function ComposedSameData() {
  return (
    <SvgFrame>
      <line x1="3" y1="24" x2="37" y2="24" stroke={AXIS} strokeWidth="0.75" />
      <rect x="6" y="14" width="5" height="10" fill={C2} opacity={0.5} rx="0.5" />
      <rect x="14" y="10" width="5" height="14" fill={C2} opacity={0.5} rx="0.5" />
      <rect x="22" y="16" width="5" height="8" fill={C2} opacity={0.5} rx="0.5" />
      <rect x="30" y="8" width="5" height="16" fill={C2} opacity={0.5} rx="0.5" />
      <circle cx="8.5" cy="14" r="1.6" fill={C1} />
      <circle cx="16.5" cy="10" r="1.6" fill={C1} />
      <circle cx="24.5" cy="16" r="1.6" fill={C1} />
      <circle cx="32.5" cy="8" r="1.6" fill={C1} />
      <path
        d="M 8.5 14 L 16.5 10 L 24.5 16 L 32.5 8"
        fill="none"
        stroke={C1}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </SvgFrame>
  );
}

/** Vertical layout: categories on Y, values along X — horizontal bars + trend. */
function ComposedVertical() {
  return (
    <SvgFrame>
      <line x1="6" y1="4" x2="6" y2="24" stroke={AXIS} strokeWidth="0.75" />
      <line x1="6" y1="24" x2="37" y2="24" stroke={AXIS} strokeWidth="0.5" opacity={0.6} />
      <rect x="8" y="5" width="18" height="4.5" fill={C2} opacity={0.55} rx="0.5" />
      <rect x="8" y="11" width="26" height="4.5" fill={C2} opacity={0.55} rx="0.5" />
      <rect x="8" y="17" width="14" height="4.5" fill={C2} opacity={0.55} rx="0.5" />
      <path
        d="M 28 7.5 L 32 13 L 24 19 L 30 22"
        fill="none"
        stroke={C1}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </SvgFrame>
  );
}

/**
 * Small schematic of how the chart will look — used next to family / variant labels.
 * `presetId` is the server preset slug (may be empty for the default variant).
 */
export function ChartMicroPreview({ chartKind, presetId }: { chartKind: SmartChartType; presetId: string }) {
  const p = presetId;

  if (chartKind === 'bar') {
    if (p === 'bar.stacked' || p === 'bar.stackedBySign') return <BarsStacked />;
    if (p === 'bar.vertical') return <BarsHorizontal />;
    if (p === 'bar.mixSign') return <BarsMixSign />;
    if (p === 'bar.biaxial') return <BarsGrouped />;
    if (p === 'bar.tiny' || p === 'bar.minHeight') return <BarsTiny />;
    return <BarsVertical />;
  }

  if (chartKind === 'line') {
    if (p === 'line.dashed') return <LineSimple dashed />;
    if (p === 'line.vertical' || p === 'line.verticalDomain') return <LineVertical />;
    if (
      p === 'line.biaxialHint' ||
      p === 'line.multiSeries' ||
      p === 'line.compareTwoLines' ||
      p === 'line.negReference'
    ) {
      return <LineTwoSeries />;
    }
    return <LineSimple />;
  }

  if (chartKind === 'area') {
    if (p === 'area.stacked' || p === 'area.percent') return <AreaSimple stacked />;
    return <AreaSimple />;
  }

  if (chartKind === 'pie') {
    if (p === 'pie.donut') return <PieDonut />;
    if (p === 'pie.straightAngle') return <PieStraightAngle />;
    if (p === 'pie.customLabel') return <PieWithLabels />;
    if (p === 'pie.rounded') return <PieRoundedGaps />;
    return <PieClassic />;
  }

  if (chartKind === 'scatter') {
    if (p === 'scatter.bubble') return <ScatterSimple bubble />;
    return <ScatterSimple />;
  }

  if (chartKind === 'composed') {
    if (p === 'composed.sameData') return <ComposedSameData />;
    if (p === 'composed.vertical') return <ComposedVertical />;
    return <ComposedLineBarArea />;
  }

  return <BarsVertical />;
}
