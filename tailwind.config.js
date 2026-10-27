/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        bg2: 'var(--bg-2)',
        ink: 'var(--ink)',
        mute: 'var(--mute)',
        faint: 'var(--faint)',
        line: 'var(--line)',
        surface: 'var(--surface)',
        accent: 'var(--accent)',
        accent2: 'var(--accent-2)',
        cyan: 'var(--cyan)',
        ok: 'var(--ok)',
        warn: 'var(--warn)',
        bad: 'var(--bad)',
        train: 'var(--train)',
        fuel: 'var(--fuel)',
        fuel2: 'var(--fuel-2)',
        recover: 'var(--recover)',
        recover2: 'var(--recover-2)',
        body: 'var(--body)',
      },
      fontFamily: {
        display: ['"Space Grotesk Variable"', 'system-ui', 'sans-serif'],
        sans: ['"Inter Variable"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono Variable"', 'ui-monospace', 'monospace'],
      },
      borderRadius: { card: '20px' },
      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        pulseGlow: {
          '0%,100%': { boxShadow: '0 0 0 0 rgba(240,160,48,0.45)' },
          '50%': { boxShadow: '0 0 0 8px rgba(240,160,48,0)' },
        },
        flicker: {
          '0%,100%': { transform: 'scaleY(1) rotate(-2deg)' },
          '50%': { transform: 'scaleY(1.08) rotate(2deg)' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.4s infinite',
        pulseGlow: 'pulseGlow 1.8s ease-in-out infinite',
        flicker: 'flicker 1.2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
