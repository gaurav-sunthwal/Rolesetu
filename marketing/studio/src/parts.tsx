import React from 'react';
import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { C, fontFamily } from './theme';

export type ItemState = 'strong' | 'partial' | 'missing' | 'neutral';
export type Item = { label: string; state: ItemState };
export type Word = { text: string; start: number; end: number };

export const Background: React.FC = () => {
  const t = useCurrentFrame() / 30;
  const x1 = 25 + Math.sin(t * 0.4) * 15;
  const y1 = 18 + Math.cos(t * 0.3) * 8;
  const x2 = 80 + Math.cos(t * 0.35) * 12;
  const y2 = 85 + Math.sin(t * 0.25) * 8;
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at ${x1}% ${y1}%, #3E45E0 0%, transparent 55%),
          radial-gradient(circle at ${x2}% ${y2}%, #B8358F 0%, transparent 50%),
          linear-gradient(165deg, #191C62 0%, #2A2398 55%, #1B1650 100%)`,
      }}
    />
  );
};

/** Splits "a *b c* d" into words, marking the starred ones to highlight. */
export const parseStars = (text: string): { word: string; hl: boolean }[] => {
  let on = false;
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const starts = w.startsWith('*');
      const ends = w.slice(starts ? 1 : 0).includes('*');
      if (starts) on = true;
      const hl = on;
      if (ends) on = false;
      return { word: w.replace(/\*/g, ''), hl };
    });
};

/** Words pop in one by one; *starred* words are yellow. */
export const Headline: React.FC<{ text: string; size: number; top: number; delay?: number }> = ({
  text,
  size,
  top,
  delay = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div
      style={{
        position: 'absolute',
        top,
        left: 70,
        right: 70,
        textAlign: 'center',
        fontFamily,
        fontWeight: 900,
        fontSize: size,
        lineHeight: 1.08,
        letterSpacing: '-0.03em',
        color: C.white,
        textShadow: '0 6px 30px rgba(0,0,0,0.3)',
      }}
    >
      {parseStars(text).map(({ word, hl }, i) => {
        const s = spring({ frame: frame - delay - i * 3, fps, config: { damping: 13, mass: 0.6 } });
        return (
          <span
            key={i}
            style={{
              display: 'inline-block',
              marginRight: '0.24em',
              opacity: Math.min(1, s * 1.5),
              transform: `translateY(${(1 - s) * 40}px)`,
              color: hl ? C.yellow : undefined,
            }}
          >
            {word}
          </span>
        );
      })}
    </div>
  );
};

export const STATE_STYLE: Record<ItemState, { fg: string; bg: string; mark: string }> = {
  strong: { fg: C.success, bg: C.successBg, mark: '✓' },
  partial: { fg: C.warning, bg: C.warningBg, mark: '~' },
  missing: { fg: C.danger, bg: C.dangerBg, mark: '✕' },
  neutral: { fg: C.primary, bg: '#E0E7FF', mark: '•' },
};

/** A white card that springs up into place. */
export const Card: React.FC<{ delay: number; style?: React.CSSProperties; children: React.ReactNode }> = ({
  delay,
  style,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - delay, fps, config: { damping: 14, mass: 0.7 } });
  return (
    <div
      style={{
        background: 'rgba(255,255,255,0.97)',
        borderRadius: 32,
        padding: '30px 36px',
        color: C.ink,
        fontFamily,
        boxShadow: '0 20px 50px rgba(0,0,0,0.35)',
        opacity: s,
        transform: `translateY(${(1 - s) * 60}px) scale(${0.94 + s * 0.06})`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};
