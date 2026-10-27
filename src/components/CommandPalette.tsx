import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUI } from '@/store/ui';
import { Icon, type IconName } from './Icon';
import { cx } from './ui';

interface Cmd {
  id: string;
  label: string;
  icon: IconName;
  hint?: string;
  run: () => void;
}

export function CommandPalette() {
  const { paletteOpen, setPalette, openQuickAdd } = useUI();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette(!useUI.getState().paletteOpen);
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [setPalette]);

  useEffect(() => {
    if (paletteOpen) {
      setQ('');
      setSel(0);
      setTimeout(() => input.current?.focus(), 30);
    }
  }, [paletteOpen]);

  const cmds: Cmd[] = useMemo(() => {
    const go = (to: string) => () => nav(to);
    return [
      { id: 'weight', label: 'Log weight', icon: 'scale', hint: 'Body', run: () => openQuickAdd('weight') },
      { id: 'start', label: 'Start workout', icon: 'play', hint: 'Train', run: go('/train?start=1') },
      { id: 'shake', label: 'Add shake', icon: 'shake', hint: 'Fuel', run: () => openQuickAdd('shake') },
      { id: 'meal', label: 'Log meal', icon: 'fuel', hint: 'Fuel', run: () => openQuickAdd('meal') },
      { id: 'water', label: 'Add water', icon: 'drop', run: () => openQuickAdd('water') },
      { id: 'note', label: 'Add note', icon: 'note', run: () => openQuickAdd('note') },
      { id: 'recover', label: 'Log sleep & recovery', icon: 'moon', run: go('/recover') },
      { id: 'today', label: 'Go to Today', icon: 'today', run: go('/') },
      { id: 'train', label: 'Go to Train', icon: 'train', run: go('/train') },
      { id: 'fuel', label: 'Go to Fuel', icon: 'fuel', run: go('/fuel') },
      { id: 'shakes', label: 'Shake lab', icon: 'shake', run: go('/fuel/shakes') },
      { id: 'mealplan', label: 'Meal plan & fitter', icon: 'list', run: go('/fuel/plan') },
      { id: 'grocery', label: 'Grocery list', icon: 'cart', run: go('/fuel/grocery') },
      { id: 'supps', label: 'Supplements', icon: 'pill', run: go('/supplements') },
      { id: 'body', label: 'Go to Body', icon: 'body', run: go('/body') },
      { id: 'plan', label: 'Plan & phases', icon: 'calendar', run: go('/plan') },
      { id: 'behind', label: "I'm behind — reflow plan", icon: 'refresh', run: go('/plan?behind=1') },
      { id: 'insights', label: 'Weekly review', icon: 'chart', run: go('/insights') },
      { id: 'health', label: 'Health & labs', icon: 'flask', run: go('/health') },
      { id: 'programs', label: 'Edit programs', icon: 'edit', run: go('/train/programs') },
      { id: 'settings', label: 'Settings', icon: 'settings', run: go('/settings') },
      { id: 'export', label: 'Export backup', icon: 'download', run: go('/settings#backup') },
    ];
  }, [nav, openQuickAdd]);

  const list = cmds.filter((c) => c.label.toLowerCase().includes(q.toLowerCase()));
  const run = (c: Cmd | undefined) => {
    if (!c) return;
    setPalette(false);
    c.run();
  };

  return (
    <AnimatePresence>
      {paletteOpen && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-start justify-center p-4 pt-[12vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setPalette(false)} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            className="glass-strong relative w-full max-w-lg overflow-hidden rounded-3xl"
            initial={{ scale: 0.96, y: -10 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.96, y: -10 }}
          >
            <div className="flex items-center gap-2 border-b border-line px-4">
              <Icon name="search" className="text-mute" />
              <input
                ref={input}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setSel(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSel((s) => Math.min(list.length - 1, s + 1));
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setSel((s) => Math.max(0, s - 1));
                  }
                  if (e.key === 'Enter') run(list[sel]);
                  if (e.key === 'Escape') setPalette(false);
                }}
                className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-faint"
                placeholder="Log weight, start workout, add shake…"
                aria-label="Search commands"
                role="combobox"
                aria-expanded="true"
                aria-controls="cmd-list"
              />
              <kbd className="chip">Esc</kbd>
            </div>
            <ul id="cmd-list" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
              {list.map((c, i) => (
                <li key={c.id} role="option" aria-selected={i === sel}>
                  <button
                    onMouseEnter={() => setSel(i)}
                    onClick={() => run(c)}
                    className={cx(
                      'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm',
                      i === sel ? 'bg-white/10' : 'hover:bg-white/5',
                    )}
                  >
                    <Icon name={c.icon} size={18} className="text-mute" />
                    <span className="flex-1">{c.label}</span>
                    {c.hint && <span className="text-xs text-faint">{c.hint}</span>}
                  </button>
                </li>
              ))}
              {!list.length && <li className="p-4 text-center text-sm text-mute">No matches</li>}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
