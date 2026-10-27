import { Link } from 'react-router-dom';
import { Icon, type IconName } from '@/components/Icon';
import { PageHeader, Stagger, StaggerItem } from '@/components/ui';
import { useSettings } from '@/hooks/useForge';

const ITEMS: { to: string; label: string; sub: string; icon: IconName; color: string }[] = [
  {
    to: '/recover',
    label: 'Recover',
    sub: 'Sleep, readiness, night routine',
    icon: 'moon',
    color: '#00d4ff',
  },
  {
    to: '/supplements',
    label: 'Supplements',
    sub: 'Timed stack & compliance',
    icon: 'pill',
    color: '#9b8cff',
  },
  { to: '/plan', label: 'Plan', sub: 'Phases, calendar, “I’m behind”', icon: 'calendar', color: '#e94560' },
  {
    to: '/insights',
    label: 'Insights',
    sub: 'Weekly review & correlations',
    icon: 'chart',
    color: '#39c77a',
  },
  {
    to: '/health',
    label: 'Health & Labs',
    sub: 'Lab log, physician notebook',
    icon: 'flask',
    color: '#f0a030',
  },
  {
    to: '/train/programs',
    label: 'Programs',
    sub: 'Edit training templates',
    icon: 'edit',
    color: '#ff4f7b',
  },
  {
    to: '/fuel/grocery',
    label: 'Grocery list',
    sub: 'From this week’s plan',
    icon: 'cart',
    color: '#4d8dff',
  },
  {
    to: '/settings',
    label: 'Settings',
    sub: 'Profile, reminders, backup',
    icon: 'settings',
    color: '#a3a3b8',
  },
];

export default function More() {
  const settings = useSettings();
  const items = settings?.endurance
    ? [
        ...ITEMS.slice(0, 6),
        {
          to: '/train/endurance',
          label: 'Endurance',
          sub: 'Runs & base plan',
          icon: 'run' as IconName,
          color: '#00d4ff',
        },
        ...ITEMS.slice(6),
      ]
    : ITEMS;
  return (
    <div>
      <PageHeader title="More" />
      <Stagger className="grid grid-cols-2 gap-2.5">
        {items.map((i) => (
          <StaggerItem key={i.to}>
            <Link
              to={i.to}
              className="glass flex h-full flex-col gap-3 p-4 transition hover:bg-white/[0.06] active:scale-[0.98]"
            >
              <span
                className="grid h-11 w-11 place-items-center rounded-2xl"
                style={{ background: `${i.color}22`, color: i.color }}
              >
                <Icon name={i.icon} size={22} />
              </span>
              <span>
                <span className="block font-display font-semibold">{i.label}</span>
                <span className="block text-xs text-mute">{i.sub}</span>
              </span>
            </Link>
          </StaggerItem>
        ))}
      </Stagger>
    </div>
  );
}
