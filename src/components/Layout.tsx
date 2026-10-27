import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Suspense, useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useSettings } from '@/hooks/useForge';
import { setFxPrefs } from '@/lib/fx';
import { useUI } from '@/store/ui';
import { CommandPalette } from './CommandPalette';
import { Icon, type IconName } from './Icon';
import { QuickAdd } from './QuickAdd';
import { PRCelebration, RestTimer, SvgDefs } from './signature';
import { ErrorBoundary, Onboarding, Reminders, Toasts } from './system';
import { PageSkeleton, cx } from './ui';

const TABS: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/', label: 'Today', icon: 'today', end: true },
  { to: '/train', label: 'Train', icon: 'train' },
  { to: '/fuel', label: 'Fuel', icon: 'fuel' },
  { to: '/body', label: 'Body', icon: 'body' },
  { to: '/more', label: 'More', icon: 'more' },
];

const SECONDARY: { to: string; label: string; icon: IconName }[] = [
  { to: '/recover', label: 'Recover', icon: 'moon' },
  { to: '/supplements', label: 'Supplements', icon: 'pill' },
  { to: '/plan', label: 'Plan', icon: 'calendar' },
  { to: '/insights', label: 'Insights', icon: 'chart' },
  { to: '/health', label: 'Health & Labs', icon: 'flask' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
];

function Sidebar({ endurance }: { endurance: boolean }) {
  const setPalette = useUI((s) => s.setPalette);
  const link = (to: string, label: string, icon: IconName, end?: boolean) => (
    <NavLink
      key={to}
      to={to}
      end={end}
      className={({ isActive }) =>
        cx(
          'flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition',
          isActive ? 'bg-white/10 text-ink' : 'text-mute hover:bg-white/5 hover:text-ink',
        )
      }
    >
      <Icon name={icon} size={19} />
      {label}
    </NavLink>
  );
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-bg/60 p-4 backdrop-blur-xl lg:flex"
    >
      <div className="mb-6 flex items-center gap-2.5 px-2 pt-2">
        <img src="/logo.svg" alt="" className="h-9 w-9" />
        <div>
          <div className="font-display text-lg font-bold tracking-tight">FORGE</div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-faint">Train · Fuel · Recover</div>
        </div>
      </div>
      <button
        onClick={() => setPalette(true)}
        className="mb-4 flex min-h-[40px] items-center gap-2 rounded-xl border border-line bg-white/5 px-3 text-sm text-mute hover:text-ink"
      >
        <Icon name="search" size={16} /> Search…
        <kbd className="ml-auto rounded-md border border-line px-1.5 text-[10px]">Ctrl K</kbd>
      </button>
      <div className="space-y-1">
        {TABS.filter((t) => t.to !== '/more').map((t) => link(t.to, t.label, t.icon, t.end))}
      </div>
      <div className="label mb-1 mt-6 px-3">More</div>
      <div className="space-y-1">
        {SECONDARY.map((t) => link(t.to, t.label, t.icon))}
        {endurance && link('/train/endurance', 'Endurance', 'run')}
      </div>
    </nav>
  );
}

function BottomTabs() {
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/75 pb-safe backdrop-blur-xl lg:hidden"
    >
      <div className="mx-auto flex max-w-lg">
        {TABS.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
            className={({ isActive }) =>
              cx(
                'relative flex min-h-[60px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition',
                isActive ? 'text-ink' : 'text-faint',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.span
                    layoutId="tab-glow"
                    className="absolute top-0 h-0.5 w-10 rounded-full"
                    style={{ background: 'var(--grad)', boxShadow: '0 0 12px rgba(233,69,96,.8)' }}
                  />
                )}
                <Icon name={t.icon} size={22} />
                {t.label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

function Fab() {
  const open = useUI((s) => s.openQuickAdd);
  return (
    <button
      onClick={() => open('menu')}
      aria-label="Quick add"
      className="btn-primary fixed bottom-[76px] right-4 z-30 h-14 w-14 !rounded-2xl p-0 lg:bottom-8 lg:right-8"
    >
      <Icon name="plus" size={26} />
    </button>
  );
}

export function Layout() {
  const settings = useSettings();
  const { pathname } = useLocation();
  const immersive = pathname.startsWith('/train/run');
  useEffect(() => {
    if (!settings) return;
    const html = document.documentElement;
    html.dataset.glow = settings.glow ? 'on' : 'off';
    html.dataset.motion = settings.reduceMotion ? 'reduce' : 'full';
    setFxPrefs({ sound: settings.sound, haptics: settings.haptics, reduceMotion: settings.reduceMotion });
  }, [settings]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <MotionConfig reducedMotion={settings?.reduceMotion ? 'always' : 'user'}>
      <div className="app-bg min-h-screen">
        <SvgDefs />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[100] focus:rounded-lg focus:bg-bg2 focus:p-2"
        >
          Skip to content
        </a>
        {!immersive && <Sidebar endurance={!!settings?.endurance} />}
        <main
          id="main"
          className={cx(
            'relative z-10 mx-auto px-4 pt-[max(12px,env(safe-area-inset-top))]',
            immersive
              ? 'max-w-xl pb-40'
              : 'max-w-3xl pb-36 lg:ml-[max(16rem,calc((100vw-48rem)/2))] lg:max-w-4xl lg:px-8 lg:pb-16',
          )}
        >
          <ErrorBoundary>
            <Suspense fallback={<PageSkeleton />}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={pathname.split('/').slice(0, 3).join('/')}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 34, mass: 0.7 }}
                >
                  <Outlet />
                </motion.div>
              </AnimatePresence>
            </Suspense>
          </ErrorBoundary>
        </main>
        {!immersive && <BottomTabs />}
        {!immersive && <Fab />}
        <RestTimer />
        <PRCelebration />
        <Toasts />
        <QuickAdd />
        <CommandPalette />
        <Onboarding />
        <Reminders />
      </div>
    </MotionConfig>
  );
}
