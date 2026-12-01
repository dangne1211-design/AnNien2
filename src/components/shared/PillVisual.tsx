import React from 'react';
import type { PillColor, PillShape, SeniorVoiceSpeed } from '../../types/annhien';

export const PILL_SHAPE_OPTIONS: ReadonlyArray<{
  id: PillShape;
  label: string;
  speechLabel: string;
}> = [
  { id: 'round', label: 'Viên tròn', speechLabel: 'viên tròn' },
  { id: 'capsule', label: 'Viên nhộng', speechLabel: 'viên nhộng' },
  { id: 'oval', label: 'Viên bầu dục', speechLabel: 'viên bầu dục' },
];

export const PILL_COLOR_OPTIONS: ReadonlyArray<{
  id: PillColor;
  label: string;
  speechLabel: string;
  primary: string;
  secondary: string;
  stroke: string;
  swatchClass: string;
}> = [
  {
    id: 'white',
    label: 'Trắng',
    speechLabel: 'màu trắng',
    primary: '#FFFFFF',
    secondary: '#EEF0F3',
    stroke: '#94A3B8',
    swatchClass: 'bg-white border-[#94A3B8]',
  },
  {
    id: 'yellow',
    label: 'Vàng',
    speechLabel: 'màu vàng',
    primary: '#FACC15',
    secondary: '#FEF08A',
    stroke: '#B45309',
    swatchClass: 'bg-[#FACC15] border-[#B45309]',
  },
  {
    id: 'green',
    label: 'Xanh lá',
    speechLabel: 'màu xanh lá',
    primary: '#34A853',
    secondary: '#D1FAE5',
    stroke: '#166534',
    swatchClass: 'bg-[#34A853] border-[#166534]',
  },
  {
    id: 'blue',
    label: 'Xanh dương',
    speechLabel: 'màu xanh dương',
    primary: '#3B82F6',
    secondary: '#DBEAFE',
    stroke: '#1D4ED8',
    swatchClass: 'bg-[#3B82F6] border-[#1D4ED8]',
  },
  {
    id: 'pink',
    label: 'Hồng',
    speechLabel: 'màu hồng',
    primary: '#F472B6',
    secondary: '#FCE7F3',
    stroke: '#BE185D',
    swatchClass: 'bg-[#F472B6] border-[#BE185D]',
  },
  {
    id: 'orange',
    label: 'Cam',
    speechLabel: 'màu cam',
    primary: '#FB923C',
    secondary: '#FFEDD5',
    stroke: '#C2410C',
    swatchClass: 'bg-[#FB923C] border-[#C2410C]',
  },
];

export function describePillAppearance(
  dosage: string,
  shape: PillShape,
  color: PillColor
): string {
  const shapeInfo = PILL_SHAPE_OPTIONS.find((s) => s.id === shape) ?? PILL_SHAPE_OPTIONS[0];
  const colorInfo = PILL_COLOR_OPTIONS.find((c) => c.id === color) ?? PILL_COLOR_OPTIONS[0];
  const cleanDosage = dosage.trim();
  const baseCount = cleanDosage.replace(/\s*viên$/i, '').trim();
  if (baseCount && baseCount !== cleanDosage) {
    return `${baseCount} ${shapeInfo.speechLabel} ${colorInfo.speechLabel}`;
  }
  return `${cleanDosage} · ${shapeInfo.speechLabel} ${colorInfo.speechLabel}`;
}

export function getVoicePlaybackRate(speed: SeniorVoiceSpeed): number {
  if (speed === 'slow') return 0.82;
  if (speed === 'fast') return 1.15;
  return 1.0;
}

interface PillVisualProps {
  shape: PillShape;
  color: PillColor;
  size?: 'sm' | 'md' | 'lg';
}

export const PillVisual: React.FC<PillVisualProps> = ({
  shape,
  color,
  size = 'md',
}) => {
  const palette = PILL_COLOR_OPTIONS.find((c) => c.id === color) ?? PILL_COLOR_OPTIONS[0];
  const dimensionClass =
    size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-12 h-12' : 'w-10 h-10';

  return (
    <div
      className={`${dimensionClass} rounded-2xl bg-[#F6F2EB] border border-[#E5DDD0] flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="w-[78%] h-[78%]">
        {shape === 'round' && (
          <>
            <circle
              cx="20"
              cy="20"
              r="12"
              fill={palette.primary}
              stroke={palette.stroke}
              strokeWidth="2.2"
            />
            <line
              x1="12"
              y1="20"
              x2="28"
              y2="20"
              stroke={palette.stroke}
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.65"
            />
            <ellipse
              cx="16"
              cy="14.5"
              rx="3.2"
              ry="1.7"
              fill="#FFFFFF"
              opacity="0.55"
              transform="rotate(-24 16 14.5)"
            />
          </>
        )}

        {shape === 'oval' && (
          <>
            <rect
              x="6"
              y="12"
              width="28"
              height="16"
              rx="8"
              fill={palette.primary}
              stroke={palette.stroke}
              strokeWidth="2.2"
              transform="rotate(-18 20 20)"
            />
            <line
              x1="19"
              y1="13"
              x2="21"
              y2="27"
              stroke={palette.stroke}
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.65"
              transform="rotate(-18 20 20)"
            />
            <ellipse
              cx="15"
              cy="16"
              rx="4.2"
              ry="1.6"
              fill="#FFFFFF"
              opacity="0.5"
              transform="rotate(-18 15 16)"
            />
          </>
        )}

        {shape === 'capsule' && (
          <g transform="rotate(-32 20 20)">
            <path
              d="M20 12 H14 A8 8 0 0 0 14 28 H20 Z"
              fill={palette.primary}
              stroke={palette.stroke}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M20 12 H26 A8 8 0 0 1 26 28 H20 Z"
              fill={palette.secondary}
              stroke={palette.stroke}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <line
              x1="20"
              y1="12"
              x2="20"
              y2="28"
              stroke={palette.stroke}
              strokeWidth="1.8"
            />
            <rect
              x="12"
              y="14.5"
              width="6"
              height="2.2"
              rx="1.1"
              fill="#FFFFFF"
              opacity="0.55"
            />
          </g>
        )}
      </svg>
    </div>
  );
};
