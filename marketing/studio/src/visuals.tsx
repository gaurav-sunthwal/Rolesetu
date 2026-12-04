import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Card, Item, STATE_STYLE } from './parts';
import { C, fontFamily } from './theme';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
// Everything sits between the headline and the captions, clear of Instagram's buttons.
const AREA: React.CSSProperties = { position: 'absolute', top: 640, left: 90, right: 130 };

const Chip: React.FC<{ item: Item; delay: number }> = ({ item, delay }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - delay, fps, config: { damping: 12 } });
  const st = STATE_STYLE[item.state];
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 10,
        margin: 8,
        padding: '12px 22px',
        borderRadius: 999,
        background: st.bg,
        color: st.fg,
        fontWeight: 800,
        fontSize: 34,
        opacity: s,
        transform: `scale(${0.7 + 0.3 * s})`,
      }}
    >
      {st.mark} {item.label}
    </span>
  );
};

export const ScoreVisual: React.FC<{ number: number; items: Item[] }> = ({ number, items }) => {
  const frame = useCurrentFrame();
  const value = Math.round(
    interpolate(frame, [8, 50], [0, number], { ...clamp, easing: Easing.out(Easing.cubic) }),
  );
  const color = value >= 70 ? C.success : value >= 45 ? C.warning : C.danger;
  const r = 150;
  const circumference = 2 * Math.PI * r;
  return (
    <div style={AREA}>
      <Card delay={0} style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 30, fontWeight: 700, color: C.muted }}>Example job · Match score</div>
        <svg width={360} height={360} viewBox="0 0 360 360" style={{ margin: '10px auto', display: 'block' }}>
          <circle cx={180} cy={180} r={r} fill="none" stroke={C.line} strokeWidth={26} />
          <circle
            cx={180}
            cy={180}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={26}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - value / 100)}
            transform="rotate(-90 180 180)"
          />
          <text x={180} y={205} textAnchor="middle" fontFamily={fontFamily} fontWeight={900} fontSize={110} fill={C.ink}>
            {value}
          </text>
        </svg>
        <div>
          {items.map((item, i) => (
            <Chip key={i} item={item} delay={45 + i * 6} />
          ))}
        </div>
      </Card>
    </div>
  );
};

export const ChecklistVisual: React.FC<{ items: Item[] }> = ({ items }) => (
  <div style={{ ...AREA, display: 'flex', flexDirection: 'column', gap: 22 }}>
    {items.map((item, i) => {
      const st = STATE_STYLE[item.state];
      return (
        <Card key={i} delay={6 + i * 9} style={{ display: 'flex', alignItems: 'center', gap: 28, padding: '26px 34px' }}>
          <div
            style={{
              width: 70,
              height: 70,
              borderRadius: 999,
              background: st.bg,
              color: st.fg,
              fontSize: 40,
              fontWeight: 900,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {st.mark}
          </div>
          <div style={{ fontSize: 44, fontWeight: 800 }}>{item.label}</div>
        </Card>
      );
    })}
  </div>
);

// What autofill types into a field, guessed from its label. An illustration, not real data.
const exampleValue = (label: string): string => {
  const l = label.toLowerCase();
  if (l.includes('email')) return 'aarav.k@gmail.com';
  if (l.includes('phone') || l.includes('mobile')) return '+91 98765 43210';
  if (l.includes('notice')) return '30 days';
  if (l.includes('salary') || l.includes('ctc')) return '8 LPA';
  if (l.includes('linkedin')) return 'linkedin.com/in/aaravk';
  if (l.includes('experience')) return '2 years';
  if (l.includes('city') || l.includes('location')) return 'Bengaluru';
  if (l.includes('name')) return 'Aarav Kumar';
  if (l.includes('relocat')) return 'Yes';
  return 'Filled from your profile';
};

export const FormVisual: React.FC<{ items: Item[] }> = ({ items }) => {
  const frame = useCurrentFrame();
  return (
    <div style={AREA}>
      <Card delay={0}>
        <div style={{ fontSize: 34, fontWeight: 800, marginBottom: 18 }}>Application form</div>
        {items.map((item, i) => {
          const start = 18 + i * 14;
          const fill = interpolate(frame, [start, start + 12], [0, 1], clamp);
          return (
            <div key={i} style={{ marginBottom: 22 }}>
              <div style={{ fontSize: 28, fontWeight: 700, color: C.muted, marginBottom: 8 }}>{item.label}</div>
              <div
                style={{
                  height: 70,
                  borderRadius: 16,
                  border: `3px solid ${fill >= 1 ? C.success : C.line}`,
                  position: 'relative',
                  overflow: 'hidden',
                  background: C.soft,
                }}
              >
                <div style={{ position: 'absolute', inset: 0, width: `${fill * 100}%`, background: C.successBg }} />
                <div style={{ position: 'absolute', left: 22, top: 14, fontSize: 32, fontWeight: 600, color: C.ink }}>
                  {exampleValue(item.label).slice(0, Math.floor(fill * exampleValue(item.label).length))}
                </div>
                {fill >= 1 && (
                  <div style={{ position: 'absolute', right: 22, top: 12, fontSize: 36, color: C.success, fontWeight: 900 }}>
                    ✓
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </Card>
    </div>
  );
};

const STAGES = ['Saved', 'Applied', 'Interview'];

export const TrackerVisual: React.FC<{ items: Item[] }> = ({ items }) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ ...AREA, display: 'flex', flexDirection: 'column', gap: 22 }}>
      {items.map((item, i) => {
        const stage = Math.min(STAGES.length - 1, Math.max(0, Math.floor((frame - 20 - i * 8) / 22)));
        const colors = [C.muted, C.primary, C.success];
        return (
          <Card key={i} delay={4 + i * 8} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: 38, fontWeight: 800 }}>{item.label}</div>
            <div
              style={{
                padding: '10px 22px',
                borderRadius: 999,
                background: colors[stage],
                color: C.white,
                fontWeight: 800,
                fontSize: 30,
              }}
            >
              {STAGES[stage]}
            </div>
          </Card>
        );
      })}
    </div>
  );
};

export const StatVisual: React.FC<{ number: number }> = ({ number }) => {
  const frame = useCurrentFrame();
  const value = Math.round(interpolate(frame, [6, 45], [0, number], { ...clamp, easing: Easing.out(Easing.cubic) }));
  return (
    <div style={{ ...AREA, right: 90, textAlign: 'center', fontFamily, color: C.yellow }}>
      <div style={{ fontSize: 300, fontWeight: 900, letterSpacing: '-0.05em', lineHeight: 1 }}>{value}</div>
    </div>
  );
};
