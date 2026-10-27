import { motion } from 'framer-motion';
import { useRef, useState } from 'react';
import type { Phase } from '@/db/types';
import { addDays, diffDays, fmtKey, type DateKey } from '@/engine/dates';
import { phaseEnd, sortPhases } from '@/engine/phase';
import { cx } from './ui';

const TYPE_COLOR: Record<Phase['type'], string> = {
  rebuild: '#7f77dd',
  bulk: '#e94560',
  deload: '#00d4ff',
  cut: '#39c77a',
  maintain: '#f0a030',
};

/**
 * Horizontal track with today marker and deload flags. In edit mode, drag the boundary between
 * two phases to move it (snaps to whole days).
 */
export function PhaseTimeline({
  phases,
  today,
  onBoundaryChange,
  editable,
  compact,
}: {
  phases: Phase[];
  today: DateKey;
  editable?: boolean;
  compact?: boolean;
  onBoundaryChange?: (leftId: string, newEnd: DateKey) => void;
}) {
  const sorted = sortPhases(phases);
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; days: number } | null>(null);
  if (!sorted.length) return null;
  const start = sorted[0].startDate;
  const end = phaseEnd(sorted[sorted.length - 1], sorted);
  const total = diffDays(start, end) + 1;
  const pct = (d: DateKey) => (diffDays(start, d) / total) * 100;
  const todayPct = Math.max(0, Math.min(100, pct(today)));

  const onPointerDown = (e: React.PointerEvent, p: Phase) => {
    if (!editable || !ref.current) return;
    e.preventDefault();
    const rect = ref.current.getBoundingClientRect();
    const startX = e.clientX;
    const move = (ev: PointerEvent) =>
      setDrag({ id: p.id, days: Math.round(((ev.clientX - startX) / rect.width) * total) });
    const up = (ev: PointerEvent) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      const days = Math.round(((ev.clientX - startX) / rect.width) * total);
      setDrag(null);
      if (days !== 0) onBoundaryChange?.(p.id, addDays(phaseEnd(p, sorted), days));
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  };

  return (
    <div>
      <div ref={ref} className={cx('relative w-full select-none', compact ? 'h-9' : 'h-14')}>
        {sorted.map((p, i) => {
          const pEnd = phaseEnd(p, sorted);
          const dragDays = drag?.id === p.id ? drag.days : 0;
          const prevDrag = i > 0 && drag?.id === sorted[i - 1].id ? drag.days : 0;
          const left = pct(addDays(p.startDate, prevDrag));
          const width = pct(addDays(pEnd, 1 + dragDays)) - left;
          const color = TYPE_COLOR[p.type];
          return (
            <div
              key={p.id}
              className="absolute top-0 h-full"
              style={{ left: `${left}%`, width: `${Math.max(0.5, width)}%` }}
            >
              <div
                className="mx-[1px] flex h-full items-center overflow-hidden rounded-lg px-1.5"
                style={{
                  background: `linear-gradient(180deg, ${color}55, ${color}22)`,
                  border: `1px solid ${color}66`,
                }}
                title={`${p.name}: ${fmtKey(p.startDate)} – ${fmtKey(pEnd)}`}
              >
                {!compact && (
                  <span className="truncate text-[10px] font-semibold text-white/90">
                    {p.type === 'deload' ? '⚑ Deload' : p.name}
                  </span>
                )}
              </div>
              {editable && i < sorted.length - 1 && (
                <button
                  className="absolute -right-2 top-0 z-10 h-full w-4 cursor-ew-resize touch-none rounded bg-white/0 hover:bg-white/20 focus-visible:bg-white/20"
                  aria-label={`Drag to move end of ${p.name}`}
                  onPointerDown={(e) => onPointerDown(e, p)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft') onBoundaryChange?.(p.id, addDays(pEnd, -1));
                    if (e.key === 'ArrowRight') onBoundaryChange?.(p.id, addDays(pEnd, 1));
                  }}
                />
              )}
            </div>
          );
        })}
        <motion.div
          className="pointer-events-none absolute -bottom-1 -top-1 w-0.5 rounded bg-white"
          style={{ left: `${todayPct}%`, boxShadow: '0 0 calc(10px * var(--glow)) #fff' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
        >
          <span className="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap text-[9px] font-bold uppercase tracking-wider text-white">
            Today
          </span>
        </motion.div>
      </div>
      {!compact && (
        <div className="mt-1.5 flex justify-between text-[10px] text-faint">
          <span>{fmtKey(start, 'MMM d, yyyy')}</span>
          <span>{fmtKey(end, 'MMM d, yyyy')}</span>
        </div>
      )}
    </div>
  );
}
