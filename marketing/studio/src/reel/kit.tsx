import React, { createContext, useContext } from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { fontFamily } from '../theme';

export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export const K = {
  bg: '#0B0D1A',
  panel: '#FFFFFF',
  ink: '#111827',
  muted: '#6B7280',
  line: '#E5E7EB',
  soft: '#F3F4F6',
  blue: '#3B5BFF',
  violet: '#8B5CF6',
  yellow: '#FFD21F',
  green: '#16A34A',
  greenBg: '#DCFCE7',
  amber: '#D97706',
  amberBg: '#FEF3C7',
  red: '#EF4444',
  redBg: '#FEE2E2',
  font: fontFamily,
};

export type Sfx = { whoosh: string; pop: string; ding: string; slam: string } | null;
export const SfxContext = createContext<Sfx>(null);

/** Plays a short sound at `at` frames into the current scene. */
export const Cue: React.FC<{ name: 'whoosh' | 'pop' | 'ding' | 'slam'; at: number; volume?: number }> = ({
  name,
  at,
  volume = 0.5,
}) => {
  const sfx = useContext(SfxContext);
  if (!sfx) return null;
  return (
    <Sequence from={Math.max(0, Math.round(at))} durationInFrames={30} layout="none">
      <Audio src={staticFile(sfx[name])} volume={volume} />
    </Sequence>
  );
};

/** 0 → 1 with a snappy overshoot, starting at `delay` frames. */
export const usePop = (delay = 0, stiffness = 260): number => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping: 13, stiffness, mass: 0.6 } });
};

/** A short shake starting at `at`, decaying over `len` frames. */
export const useShake = (at: number, strength = 18, len = 10): string => {
  const frame = useCurrentFrame();
  const t = frame - at;
  if (t < 0 || t > len) return 'translate(0px, 0px)';
  const k = (1 - t / len) * strength;
  return `translate(${Math.sin(t * 2.7) * k}px, ${Math.cos(t * 3.3) * k}px)`;
};

/** Scale bump at each frame in `at`: the "punch-in" editors use on a beat. */
export const usePunch = (at: number[], amount = 0.06): number => {
  const frame = useCurrentFrame();
  return at.reduce((scale, f) => {
    const t = frame - f;
    if (t < 0 || t > 8) return scale;
    return scale + amount * Math.sin((t / 8) * Math.PI);
  }, 1);
};

/** Every scene sits on this: deep navy, slow-moving colour, a faint grid. */
export const Stage: React.FC<{ tint?: string; children: React.ReactNode }> = ({ tint = K.blue, children }) => {
  const frame = useCurrentFrame();
  const t = frame / 30;
  return (
    <AbsoluteFill style={{ background: K.bg, fontFamily: K.font, overflow: 'hidden' }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${30 + Math.sin(t * 0.7) * 12}% ${25 + Math.cos(t * 0.5) * 8}%, ${tint}55 0%, transparent 50%),
            radial-gradient(circle at ${75 + Math.cos(t * 0.6) * 10}% ${80 + Math.sin(t * 0.4) * 8}%, ${K.violet}44 0%, transparent 45%)`,
        }}
      />
      <AbsoluteFill
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)',
          backgroundSize: '90px 90px',
          backgroundPosition: `0 ${(frame * 1.5) % 90}px`,
        }}
      />
      {children}
    </AbsoluteFill>
  );
};

/** Text that slams in from big to its size, word by word. */
export const Slam: React.FC<{
  words: string;
  delay?: number;
  size: number;
  color?: string;
  top: number;
  stagger?: number;
  weight?: number;
}> = ({ words, delay = 0, size, color = '#fff', top, stagger = 2, weight = 900 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div
      style={{
        position: 'absolute',
        top,
        left: 60,
        right: 60,
        textAlign: 'center',
        fontSize: size,
        fontWeight: weight,
        lineHeight: 1.02,
        letterSpacing: '-0.035em',
        color,
      }}
    >
      {words.split(' ').map((w, i) => {
        const s = spring({ frame: frame - delay - i * stagger, fps, config: { damping: 14, stiffness: 320, mass: 0.5 } });
        return (
          <span
            key={i}
            style={{
              display: 'inline-block',
              marginRight: '0.22em',
              opacity: interpolate(s, [0, 0.3], [0, 1], clamp),
              transform: `scale(${1.8 - 0.8 * s})`,
              filter: `blur(${(1 - Math.min(1, s)) * 8}px)`,
            }}
          >
            {w}
          </span>
        );
      })}
    </div>
  );
};

export const Cursor: React.FC<{ x: number; y: number; press?: number }> = ({ x, y, press = 0 }) => (
  <div style={{ position: 'absolute', left: x, top: y, transform: `scale(${1 - press * 0.18})`, transformOrigin: 'top left', zIndex: 20 }}>
    <svg width="58" height="66" viewBox="0 0 24 28">
      <path d="M2 2 L2 22 L7.5 17 L11 25.5 L14.5 24 L11 15.8 L18.5 15.8 Z" fill="#fff" stroke="#111" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  </div>
);

/** A browser-like window the product screens sit in. */
export const Window: React.FC<{ url: string; style?: React.CSSProperties; children: React.ReactNode }> = ({ url, style, children }) => (
  <div
    style={{
      position: 'absolute',
      background: K.panel,
      borderRadius: 34,
      overflow: 'hidden',
      boxShadow: '0 40px 90px rgba(0,0,0,0.55), 0 0 0 2px rgba(255,255,255,0.08)',
      ...style,
    }}
  >
    <div style={{ height: 70, background: K.soft, display: 'flex', alignItems: 'center', gap: 12, padding: '0 26px', borderBottom: `2px solid ${K.line}` }}>
      {['#FF5F57', '#FEBC2E', '#28C840'].map((c) => (
        <div key={c} style={{ width: 18, height: 18, borderRadius: 9, background: c }} />
      ))}
      <div style={{ marginLeft: 18, flex: 1, height: 40, borderRadius: 20, background: '#fff', color: K.muted, fontSize: 24, display: 'flex', alignItems: 'center', padding: '0 20px' }}>
        {url}
      </div>
    </div>
    {children}
  </div>
);

/** The score ring Rolesetu shows; `value` animates in. */
export const Ring: React.FC<{ value: number; size: number; stroke?: number }> = ({ value, size, stroke = 10 }) => {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = value >= 70 ? K.green : value >= 45 ? K.amber : K.red;
  return (
    <svg width={size} height={size}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="#fff" stroke={K.line} strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - value / 100)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x="50%" y="54%" textAnchor="middle" dominantBaseline="middle" fontFamily={K.font} fontWeight={900} fontSize={size * 0.38} fill={K.ink}>
        {Math.round(value)}
      </text>
    </svg>
  );
};
