import type { CSSProperties } from 'react';
import { fmtKey } from '@/engine/dates';

export const axis = {
  stroke: 'rgba(255,255,255,.12)',
  tick: { fill: '#8b8ba6', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' },
  tickLine: false,
  axisLine: false,
} as const;

export const grid = { stroke: 'rgba(255,255,255,.05)', vertical: false } as const;

export const tooltipStyle: {
  contentStyle: CSSProperties;
  labelStyle: CSSProperties;
  itemStyle: CSSProperties;
  cursor: { stroke: string };
} = {
  contentStyle: {
    background: 'rgba(18,18,30,.95)',
    border: '1px solid rgba(255,255,255,.1)',
    borderRadius: 12,
    fontSize: 12,
    color: '#f2f2f8',
  },
  labelStyle: { color: '#a3a3b8', marginBottom: 4 },
  itemStyle: { color: '#f2f2f8', padding: 0 },
  cursor: { stroke: 'rgba(255,255,255,.15)' },
};

export const dateTick = (d: string) =>
  typeof d === 'string' && d.length === 10 ? fmtKey(d, 'MMM d') : String(d);
