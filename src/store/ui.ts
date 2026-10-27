import { create } from 'zustand';

export type QuickAddKind = 'weight' | 'meal' | 'shake' | 'water' | 'note';

export interface Toast {
  id: number;
  title: string;
  body?: string;
  tone: 'info' | 'good' | 'warn' | 'bad';
  action?: { label: string; to: string };
}

interface RestTimer {
  endsAt: number;
  duration: number;
  label: string;
}

interface UIState {
  toasts: Toast[];
  toast: (t: Omit<Toast, 'id'>) => void;
  dismiss: (id: number) => void;

  paletteOpen: boolean;
  setPalette: (open: boolean) => void;

  quickAdd: QuickAddKind | 'menu' | null;
  openQuickAdd: (k: QuickAddKind | 'menu' | null) => void;

  rest: RestTimer | null;
  startRest: (sec: number, label: string) => void;
  adjustRest: (deltaSec: number) => void;
  stopRest: () => void;

  pr: { label: string; key: number } | null;
  celebrate: (label: string) => void;
  clearPR: () => void;

  /** Debug override of "today" via ?date=yyyy-mm-dd (screenshots/testing). */
  dateOverride: string | null;
}

let toastId = 0;

const initialOverride = (() => {
  if (typeof location === 'undefined') return null;
  const d = new URLSearchParams(location.search).get('date');
  return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
})();

export const useUI = create<UIState>((set, get) => ({
  toasts: [],
  toast: (t) => {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { ...t, id }] }));
    setTimeout(() => get().dismiss(id), t.tone === 'bad' || t.tone === 'warn' ? 7000 : 4000);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),

  paletteOpen: false,
  setPalette: (paletteOpen) => set({ paletteOpen }),

  quickAdd: null,
  openQuickAdd: (quickAdd) => set({ quickAdd }),

  rest: null,
  startRest: (sec, label) => set({ rest: { endsAt: Date.now() + sec * 1000, duration: sec, label } }),
  adjustRest: (d) =>
    set((s) =>
      s.rest
        ? {
            rest: { ...s.rest, endsAt: s.rest.endsAt + d * 1000, duration: Math.max(5, s.rest.duration + d) },
          }
        : s,
    ),
  stopRest: () => set({ rest: null }),

  pr: null,
  celebrate: (label) => set({ pr: { label, key: Date.now() } }),
  clearPR: () => set({ pr: null }),

  dateOverride: initialOverride,
}));
