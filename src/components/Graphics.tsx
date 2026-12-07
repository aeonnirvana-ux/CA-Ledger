import React from 'react';
import type { CategoryBreakdownItem, ComplianceCategory, EntityType } from '../types';

export const CATEGORY_COLORS: Record<
  ComplianceCategory,
  { stroke: string; bg: string; softBg: string; text: string; bar: string }
> = {
  'GST (GSTR-1/3B)': {
    stroke: '#007AFF',
    bg: 'bg-[#007AFF]',
    softBg: 'bg-blue-50',
    text: 'text-blue-700',
    bar: 'from-[#0A84FF] to-[#007AFF]',
  },
  'Income Tax (ITR)': {
    stroke: '#5856D6',
    bg: 'bg-[#5856D6]',
    softBg: 'bg-indigo-50',
    text: 'text-indigo-700',
    bar: 'from-[#6E6CE8] to-[#5856D6]',
  },
  'TDS Return': {
    stroke: '#FF9500',
    bg: 'bg-[#FF9500]',
    softBg: 'bg-orange-50',
    text: 'text-orange-700',
    bar: 'from-[#FFAB2E] to-[#FF9500]',
  },
  'ROC / MCA Annual': {
    stroke: '#AF52DE',
    bg: 'bg-[#AF52DE]',
    softBg: 'bg-purple-50',
    text: 'text-purple-700',
    bar: 'from-[#C16EF0] to-[#AF52DE]',
  },
  'Tax Audit': {
    stroke: '#00B3A6',
    bg: 'bg-[#00B3A6]',
    softBg: 'bg-teal-50',
    text: 'text-teal-700',
    bar: 'from-[#20C9BD] to-[#00B3A6]',
  },
};

export function CircularGauge({
  percentage,
  size = 64,
  strokeWidth = 6,
  trackColor = 'rgba(255,255,255,0.25)',
  strokeColor = '#FFFFFF',
  label,
  labelClassName = 'text-white',
}: {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  trackColor?: string;
  strokeColor?: string;
  label?: string;
  labelClassName?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percentage));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${clamped}% progress`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-500"
        />
      </svg>
      <span
        className={`absolute font-mono tabular-nums text-xs font-semibold ${labelClassName}`}
      >
        {label ?? `${Math.round(clamped)}%`}
      </span>
    </div>
  );
}

export function MiniSparkline({
  values,
  stroke = '#FFFFFF',
  fill = 'rgba(255,255,255,0.18)',
  width = 112,
  height = 38,
}: {
  values: number[];
  stroke?: string;
  fill?: string;
  width?: number;
  height?: number;
}) {
  const safe = values.length > 1 ? values : [1, 2, 1, 3];
  const max = Math.max(...safe, 1);
  const min = Math.min(...safe, 0);
  const range = Math.max(max - min, 1);
  const padY = 4;

  const points = safe.map((v, i) => {
    const x = (i / (safe.length - 1)) * width;
    const y = height - padY - ((v - min) / range) * (height - padY * 2);
    return { x, y };
  });

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="overflow-visible shrink-0"
      aria-hidden="true"
    >
      <path d={areaPath} fill={fill} />
      <path d={linePath} fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle
        cx={points[points.length - 1].x}
        cy={points[points.length - 1].y}
        r="3"
        fill={stroke}
      />
    </svg>
  );
}

export function CategoryDonutChart({
  items,
  selectedCategory,
  onSelectCategory,
}: {
  items: CategoryBreakdownItem[];
  selectedCategory: ComplianceCategory | null;
  onSelectCategory: (cat: ComplianceCategory | null) => void;
}) {
  const total = items.reduce((acc, item) => acc + item.total, 0);
  const filedTotal = items.reduce((acc, item) => acc + item.filed, 0);
  const size = 168;
  const strokeWidth = 20;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#E5E7EB"
          strokeWidth={strokeWidth}
        />
        {items.map((item) => {
          if (item.total === 0 || total === 0) return null;
          const fraction = item.total / total;
          const dashLen = Math.max(0, fraction * circumference - 3);
          const dashOffset = -(cumulative * circumference);
          cumulative += fraction;
          const color = CATEGORY_COLORS[item.category]?.stroke ?? '#007AFF';
          const isDimmed = selectedCategory !== null && selectedCategory !== item.category;

          return (
            <circle
              key={item.category}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={color}
              strokeWidth={selectedCategory === item.category ? strokeWidth + 3 : strokeWidth}
              strokeDasharray={`${dashLen} ${circumference}`}
              strokeDashoffset={dashOffset}
              strokeLinecap="butt"
              opacity={isDimmed ? 0.3 : 1}
              className="cursor-pointer transition-all duration-200"
              onClick={() =>
                onSelectCategory(selectedCategory === item.category ? null : item.category)
              }
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-3">
        <span className="font-mono tabular-nums text-2xl font-bold text-[#1D1D1F] leading-none">
          {total > 0 ? Math.round((filedTotal / total) * 100) : 0}%
        </span>
        <span className="text-[11px] font-medium text-slate-500 mt-1">
          {filedTotal}/{total} Filed
        </span>
      </div>
    </div>
  );
}

const FOLDER_PALETTE: Record<EntityType, { back: string; frontTop: string; frontBottom: string; badge: string }> = {
  'Pvt Ltd': {
    back: '#1A73E8',
    frontTop: '#5AC8FA',
    frontBottom: '#007AFF',
    badge: '#0051B3',
  },
  'Partnership / LLP': {
    back: '#7C3AED',
    frontTop: '#C084FC',
    frontBottom: '#8B5CF6',
    badge: '#5B21B6',
  },
  Proprietorship: {
    back: '#EA580C',
    frontTop: '#FDBA74',
    frontBottom: '#FF9500',
    badge: '#C2410C',
  },
  Individual: {
    back: '#0D9488',
    frontTop: '#5EEAD4',
    frontBottom: '#14B8A6',
    badge: '#0F766E',
  },
};

export function MacFolderGraphic({
  entityType,
  unlocked,
}: {
  entityType: EntityType;
  unlocked: boolean;
}) {
  const palette = FOLDER_PALETTE[entityType] ?? FOLDER_PALETTE['Pvt Ltd'];
  const gradId = `mac-folder-${entityType.replace(/[^a-z]/gi, '')}-${unlocked ? 'open' : 'lock'}`;

  return (
    <svg width="52" height="44" viewBox="0 0 52 44" fill="none" aria-hidden="true" className="shrink-0 drop-shadow-xs">
      <defs>
        <linearGradient id={gradId} x1="26" y1="10" x2="26" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={unlocked ? '#34D399' : palette.frontTop} />
          <stop offset="100%" stopColor={unlocked ? '#059669' : palette.frontBottom} />
        </linearGradient>
      </defs>
      {/* Back tab */}
      <path
        d="M3 8C3 5.23858 5.23858 3 8 3H18.4C19.85 3 21.22 3.63 22.17 4.72L24.3 7.18C24.87 7.83 25.69 8.2 26.55 8.2H44C46.7614 8.2 49 10.4386 49 13.2V35C49 37.7614 46.7614 40 44 40H8C5.23858 40 3 37.7614 3 35V8Z"
        fill={unlocked ? '#047857' : palette.back}
      />
      {/* Paper sheet peeking out */}
      <rect x="8" y="9.5" width="36" height="8" rx="2.5" fill="rgba(255,255,255,0.82)" />
      {/* Front folder body */}
      <rect x="2" y="13" width="48" height="29" rx="6.5" fill={`url(#${gradId})`} />
      {/* Subtle top gloss line */}
      <path d="M8.5 14.5H43.5" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" strokeLinecap="round" />
      {/* Center security glyph */}
      {unlocked ? (
        <path
          d="M22.5 27.5L25 30L30 24.5"
          stroke="rgba(255,255,255,0.95)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <g opacity="0.9">
          <rect x="21.5" y="26" width="9" height="7" rx="1.8" fill="rgba(255,255,255,0.9)" />
          <path
            d="M23.5 26V24.2C23.5 22.8 24.6 21.8 26 21.8C27.4 21.8 28.5 22.8 28.5 24.2V26"
            stroke="rgba(255,255,255,0.9)"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </g>
      )}
    </svg>
  );
}

const AVATAR_GRADIENTS = [
  'from-[#0A84FF] to-[#5856D6]',
  'from-[#AF52DE] to-[#FF2D55]',
  'from-[#00C7BE] to-[#007AFF]',
  'from-[#FF9500] to-[#FF3B30]',
  'from-[#34C759] to-[#00B3A6]',
];

export function StaffAvatar({ name, index }: { name: string; index: number }) {
  const parts = name
    .replace(/^CA\s+/i, '')
    .trim()
    .split(/\s+/);
  const initials = ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase();
  const gradient = AVATAR_GRADIENTS[index % AVATAR_GRADIENTS.length];

  return (
    <div
      className={`w-9 h-9 rounded-full bg-gradient-to-br ${gradient} text-white text-xs font-semibold flex items-center justify-center shrink-0 shadow-xs`}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}
