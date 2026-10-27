import type { Muscle } from '@/db/types';

type Region = { m: Muscle; d: string };

/** Stylised front/back silhouettes; regions are simple shapes so the map stays light. */
const FRONT: Region[] = [
  { m: 'traps', d: 'M44 34 L56 34 L60 40 L40 40 Z' },
  {
    m: 'front-delts',
    d: 'M31 42 a7 7 0 0 1 10 -2 l0 10 a6 6 0 0 1 -11 -1 z M69 42 a7 7 0 0 0 -10 -2 l0 10 a6 6 0 0 0 11 -1 z',
  },
  {
    m: 'side-delts',
    d: 'M28 44 a5 6 0 0 1 4 -3 l-1 9 a4 4 0 0 1 -4 -2 z M72 44 a5 6 0 0 0 -4 -3 l1 9 a4 4 0 0 0 4 -2 z',
  },
  { m: 'chest', d: 'M41 41 h8.5 v13 a9 6 0 0 1 -10 -2 z M59 41 h-8.5 v13 a9 6 0 0 0 10 -2 z' },
  {
    m: 'biceps',
    d: 'M28 51 a4 4 0 0 1 7 0 l-1 13 a3.5 3.5 0 0 1 -7 0 z M72 51 a4 4 0 0 0 -7 0 l1 13 a3.5 3.5 0 0 0 7 0 z',
  },
  { m: 'forearms', d: 'M26 66 h7 l-2 16 h-5 z M74 66 h-7 l2 16 h5 z' },
  { m: 'abs', d: 'M44 56 h12 v24 a6 4 0 0 1 -12 0 z' },
  { m: 'obliques', d: 'M39 56 l4 1 v22 l-4 -4 z M61 56 l-4 1 v22 l4 -4 z' },
  { m: 'quads', d: 'M38 86 h10 l-1 28 h-8 z M62 86 h-10 l1 28 h8 z' },
  { m: 'adductors', d: 'M48 86 h4 l-1 14 h-2 z' },
  { m: 'calves', d: 'M39 120 h7 l-1 22 h-5 z M61 120 h-7 l1 22 h5 z' },
];

const BACK: Region[] = [
  { m: 'traps', d: 'M42 34 L58 34 L62 44 L50 52 L38 44 Z' },
  {
    m: 'rear-delts',
    d: 'M30 43 a7 7 0 0 1 9 -2 l0 9 a6 6 0 0 1 -10 -2 z M70 43 a7 7 0 0 0 -9 -2 l0 9 a6 6 0 0 0 10 -2 z',
  },
  { m: 'upper-back', d: 'M40 45 l10 8 l10 -8 v10 l-10 4 l-10 -4 z' },
  { m: 'lats', d: 'M39 52 l10 6 v12 l-8 -3 z M61 52 l-10 6 v12 l8 -3 z' },
  {
    m: 'triceps',
    d: 'M28 51 a4 4 0 0 1 7 0 l-1 13 a3.5 3.5 0 0 1 -7 0 z M72 51 a4 4 0 0 0 -7 0 l1 13 a3.5 3.5 0 0 0 7 0 z',
  },
  { m: 'forearms', d: 'M26 66 h7 l-2 16 h-5 z M74 66 h-7 l2 16 h5 z' },
  { m: 'lower-back', d: 'M44 70 h12 v10 h-12 z' },
  { m: 'glutes', d: 'M39 81 h10.5 v11 a6 5 0 0 1 -11 -2 z M61 81 h-10.5 v11 a6 5 0 0 0 11 -2 z' },
  { m: 'hamstrings', d: 'M39 95 h9 l-1 22 h-7 z M61 95 h-9 l1 22 h7 z' },
  { m: 'calves', d: 'M39 120 h7 l-1 22 h-5 z M61 120 h-7 l1 22 h5 z' },
];

const SILHOUETTE =
  'M50 14 a8 9 0 1 1 -0.01 0 z M42 32 h16 l14 8 l4 26 l-2 18 h-6 l-2 -16 l-2 -4 v20 l-2 40 l-2 26 h-6 l-1 -28 l-1 -20 h-2 l-1 20 l-1 28 h-6 l-2 -26 l-2 -40 v-20 l-2 4 l-2 16 h-6 l-2 -18 l4 -26 z';

function View({ regions, sets, title }: { regions: Region[]; sets: Map<Muscle, number>; title: string }) {
  const max = 20;
  return (
    <figure className="flex flex-col items-center">
      <svg
        viewBox="16 8 68 140"
        className="h-56 w-auto"
        role="img"
        aria-label={`${title} muscles trained this week`}
      >
        <path d={SILHOUETTE} fill="rgba(255,255,255,.04)" stroke="rgba(255,255,255,.12)" strokeWidth={0.6} />
        {regions.map((r, i) => {
          const s = sets.get(r.m) ?? 0;
          const t = Math.min(1, s / max);
          return (
            <path
              key={i}
              d={r.d}
              fill={s > 0 ? `rgba(233,69,96,${0.2 + t * 0.8})` : 'rgba(255,255,255,.06)'}
              stroke={s > 0 ? 'rgba(255,120,150,.6)' : 'rgba(255,255,255,.08)'}
              strokeWidth={0.5}
              style={
                s > 0 ? { filter: `drop-shadow(0 0 ${2 + t * 4}px rgba(233,69,96,${0.6 * t}))` } : undefined
              }
            >
              <title>{`${r.m}: ${Math.round(s * 10) / 10} sets`}</title>
            </path>
          );
        })}
      </svg>
      <figcaption className="label mt-1">{title}</figcaption>
    </figure>
  );
}

export function BodyMap({ sets }: { sets: Map<Muscle, number> }) {
  return (
    <div className="flex items-start justify-center gap-6">
      <View regions={FRONT} sets={sets} title="Front" />
      <View regions={BACK} sets={sets} title="Back" />
    </div>
  );
}
