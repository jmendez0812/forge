/** Haptics, sounds and confetti — small, dependency-free, and all respect user settings. */

let audio: AudioContext | null = null;
function ctx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  audio ??= new AC();
  return audio;
}

const prefs = { sound: true, haptics: true, reduceMotion: false };
export function setFxPrefs(p: Partial<typeof prefs>): void {
  Object.assign(prefs, p);
}
export function motionReduced(): boolean {
  return (
    prefs.reduceMotion ||
    (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)
  );
}

export function haptic(pattern: number | number[] = 12): void {
  if (!prefs.haptics) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported */
  }
}

function tone(freq: number, start: number, dur: number, gain = 0.08, type: OscillatorType = 'sine'): void {
  const a = ctx();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, a.currentTime + start);
  g.gain.linearRampToValueAtTime(gain, a.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + start);
  o.stop(a.currentTime + start + dur + 0.05);
}

export function playSound(kind: 'tick' | 'done' | 'pr'): void {
  if (!prefs.sound) return;
  try {
    void ctx()?.resume();
    if (kind === 'tick') tone(880, 0, 0.08, 0.04);
    if (kind === 'done') {
      tone(660, 0, 0.15);
      tone(880, 0.16, 0.25);
    }
    if (kind === 'pr') {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.09, 0.3, 0.07, 'triangle'));
    }
  } catch {
    /* audio blocked */
  }
}

/** Canvas confetti burst; resolves when finished. */
export function confetti(origin: { x: number; y: number } = { x: 0.5, y: 0.4 }): void {
  if (motionReduced() || typeof document === 'undefined') return;
  const c = document.createElement('canvas');
  c.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:100';
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = innerWidth * dpr;
  c.height = innerHeight * dpr;
  document.body.appendChild(c);
  const g = c.getContext('2d');
  if (!g) return;
  g.scale(dpr, dpr);
  const colors = ['#e94560', '#7f77dd', '#00d4ff', '#39c77a', '#f0a030', '#ffffff'];
  const parts = Array.from({ length: 140 }, () => {
    const a = Math.random() * Math.PI * 2;
    const v = 4 + Math.random() * 9;
    return {
      x: origin.x * innerWidth,
      y: origin.y * innerHeight,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 6,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.4,
      w: 5 + Math.random() * 6,
      h: 3 + Math.random() * 4,
      color: colors[(Math.random() * colors.length) | 0],
    };
  });
  const t0 = performance.now();
  const frame = (t: number) => {
    const life = (t - t0) / 1800;
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.28;
      p.vx *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      g.save();
      g.globalAlpha = Math.max(0, 1 - life);
      g.translate(p.x, p.y);
      g.rotate(p.r);
      g.fillStyle = p.color;
      g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      g.restore();
    }
    if (life < 1) requestAnimationFrame(frame);
    else c.remove();
  };
  requestAnimationFrame(frame);
}
