import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame } from 'remotion';
import { Cue, Cursor, K, Slam, Stage, Window, clamp, usePop, usePunch, useShake } from './kit';
import type { SceneProps } from './scenes';

const split = (s: string): string[] => s.split('|').map((p) => p.trim());

// --- Stale listings, then CLOSED -----------------------------------------------------------

export const Stale: React.FC<SceneProps> = ({ text, dur }) => {
  const frame = useCurrentFrame();
  const stampAt = Math.round(dur * 0.5);
  const shake = useShake(stampAt, 24, 12);
  const stamp = usePop(stampAt, 400);
  const cards = text.slice(1).map(split);
  return (
    <Stage tint={K.red}>
      <div style={{ position: 'absolute', inset: 0, transform: shake }}>
        <Slam words={text[0] ?? 'That job you applied to?'} size={84} top={250} stagger={2} />
        {cards.map(([title, company, age, applicants], i) => {
          const s = spring({ frame: frame - i * 3, fps: 30, config: { damping: 15, stiffness: 260 } });
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                top: 560 + i * 34,
                left: 90 + i * 14,
                right: 150 - i * 14,
                background: '#fff',
                borderRadius: 28,
                padding: '30px 36px',
                boxShadow: '0 24px 60px rgba(0,0,0,0.5)',
                transform: `translateY(${(1 - s) * 700}px) rotate(${(i - 1) * 2.5}deg)`,
                filter: frame >= stampAt ? 'grayscale(0.85)' : 'none',
                color: K.ink,
              }}
            >
              <div style={{ fontSize: 42, fontWeight: 900 }}>{title}</div>
              <div style={{ fontSize: 28, fontWeight: 600, color: K.muted, marginTop: 4 }}>{company}</div>
              <div style={{ display: 'flex', gap: 14, marginTop: 20 }}>
                <span style={{ background: K.amberBg, color: K.amber, fontWeight: 800, fontSize: 26, padding: '8px 18px', borderRadius: 999 }}>🕒 {age}</span>
                <span style={{ background: K.soft, color: '#374151', fontWeight: 700, fontSize: 26, padding: '8px 18px', borderRadius: 999 }}>{applicants}</span>
              </div>
            </div>
          );
        })}
        <div
          style={{
            position: 'absolute',
            top: 700,
            left: 0,
            right: 40,
            display: 'flex',
            justifyContent: 'center',
            opacity: interpolate(stamp, [0, 0.2], [0, 1], clamp),
            transform: `scale(${1.9 - 0.9 * stamp}) rotate(-12deg)`,
          }}
        >
          <div style={{ border: `12px solid ${K.red}`, color: K.red, background: 'rgba(255,255,255,0.92)', fontSize: 120, fontWeight: 900, padding: '4px 40px', borderRadius: 26, letterSpacing: '0.04em' }}>
            CLOSED
          </div>
        </div>
      </div>
      <Cue name="slam" at={stampAt} volume={0.85} />
    </Stage>
  );
};

// --- Career sites feed Rolesetu every morning --------------------------------------------------

export const Sources: React.FC<SceneProps> = ({ text, dur }) => {
  const frame = useCurrentFrame();
  const sources = text.slice(1);
  const hub = usePop(2, 260);
  const hubX = 540;
  const hubY = 1080;
  return (
    <Stage>
      <div style={{ position: 'absolute', top: 210, width: '100%', display: 'flex', justifyContent: 'center', transform: `scale(${usePop(0, 260)})` }}>
        <div style={{ background: K.yellow, color: K.ink, fontWeight: 900, fontSize: 46, padding: '14px 36px', borderRadius: 999 }}>☀ {text[0] ?? 'Every morning'}</div>
      </div>
      {sources.map((name, i) => {
        const angle = Math.PI * (1.05 + (i / Math.max(1, sources.length - 1)) * 0.9);
        const r = 380;
        const x = hubX + Math.cos(angle) * r * 1.05;
        const y = hubY - 140 + Math.sin(angle) * r * 0.9;
        const s = usePop(3 + i * 3, 280);
        return (
          <React.Fragment key={name}>
            {[0, 1, 2].map((k) => {
              const t = ((frame - 10 - i * 4 + k * 12) % 36) / 36;
              if (frame < 10 + i * 4) return null;
              const px = x + (hubX - x) * Easing.in(Easing.quad)(t);
              const py = y + (hubY - y) * Easing.in(Easing.quad)(t);
              return (
                <div key={k} style={{ position: 'absolute', left: px - 24, top: py - 16, width: 48, height: 32, borderRadius: 8, background: '#fff', opacity: 1 - t * 0.6, boxShadow: '0 6px 16px rgba(0,0,0,0.4)' }}>
                  <div style={{ margin: '8px 8px 0', height: 5, borderRadius: 3, background: K.blue }} />
                  <div style={{ margin: '5px 8px 0', height: 5, width: 20, borderRadius: 3, background: K.line }} />
                </div>
              );
            })}
            <div
              style={{
                position: 'absolute',
                left: x,
                top: y,
                transform: `translate(-50%, -50%) scale(${s})`,
                background: 'rgba(255,255,255,0.96)',
                color: K.ink,
                fontWeight: 800,
                fontSize: 32,
                padding: '14px 26px',
                borderRadius: 18,
                whiteSpace: 'nowrap',
                boxShadow: '0 14px 30px rgba(0,0,0,0.4)',
              }}
            >
              {name}
            </div>
          </React.Fragment>
        );
      })}
      <div
        style={{
          position: 'absolute',
          left: hubX,
          top: hubY,
          transform: `translate(-50%, -50%) scale(${hub * (1 + 0.05 * Math.sin(frame / 3))})`,
          width: 220,
          height: 220,
          borderRadius: 56,
          background: K.blue,
          color: '#fff',
          fontSize: 150,
          fontWeight: 900,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 0 0 14px rgba(59,91,255,0.25), 0 30px 80px rgba(59,91,255,0.6)',
        }}
      >
        R
      </div>
      <Cue name="whoosh" at={0} volume={0.3} />
      <Cue name="pop" at={Math.round(dur * 0.3)} volume={0.3} />
    </Stage>
  );
};

// --- Only this week: older jobs drop away ------------------------------------------------------------

export const Fresh: React.FC<SceneProps> = ({ text, dur }) => {
  const frame = useCurrentFrame();
  const sweepAt = Math.round(dur * 0.35);
  const rows = text.slice(1).map(split);
  const punch = usePunch([sweepAt + 6]);
  return (
    <Stage tint={K.green}>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${punch})` }}>
        <div style={{ position: 'absolute', top: 230, width: '100%', display: 'flex', justifyContent: 'center', transform: `scale(${usePop(sweepAt, 320)})` }}>
          <div style={{ background: K.green, color: '#fff', fontWeight: 900, fontSize: 52, padding: '14px 40px', borderRadius: 999 }}>✓ {text[0] ?? 'Posted in the last 7 days'}</div>
        </div>
        {rows.map(([title, age, fresh], i) => {
          const isFresh = fresh === 'fresh';
          const enter = spring({ frame: frame - i * 2, fps: 30, config: { damping: 15, stiffness: 280 } });
          const out = isFresh ? 0 : interpolate(frame, [sweepAt + i * 2, sweepAt + 10 + i * 2], [0, 1], { ...clamp, easing: Easing.in(Easing.cubic) });
          const freshIndex = rows.slice(0, i).filter((r) => r[2] === 'fresh').length;
          const settledTop = 400 + freshIndex * 150;
          const startTop = 400 + i * 135;
          const top = isFresh ? interpolate(frame, [sweepAt + 10, sweepAt + 20], [startTop, settledTop], { ...clamp, easing: Easing.inOut(Easing.cubic) }) : startTop;
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                top,
                left: 80,
                right: 140,
                background: '#fff',
                borderRadius: 24,
                padding: '24px 30px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                color: K.ink,
                boxShadow: isFresh && frame > sweepAt ? `0 0 0 4px ${K.green}, 0 18px 40px rgba(0,0,0,0.4)` : '0 18px 40px rgba(0,0,0,0.4)',
                opacity: enter * (1 - out),
                transform: `translateX(${(1 - enter) * 600 + out * -900}px) rotate(${out * -8}deg)`,
              }}
            >
              <div style={{ fontSize: 36, fontWeight: 800, textDecoration: out > 0.05 ? 'line-through' : 'none' }}>{title}</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: isFresh ? K.green : K.red, background: isFresh ? K.greenBg : K.redBg, padding: '8px 18px', borderRadius: 999 }}>{age}</div>
            </div>
          );
        })}
      </div>
      <Cue name="whoosh" at={sweepAt} volume={0.45} />
    </Stage>
  );
};

// --- The real Fresh jobs page: best match first --------------------------------------------------------

// The dashboard's own dark theme, so the Reel looks like what people will open.
const D = { page: '#0E1015', card: '#15171D', line: '#2A2D36', text: '#F3F4F6', muted: '#9CA3AF', green: '#4ADE80', greenBg: 'rgba(74,222,128,0.12)', red: '#F87171', redBg: 'rgba(248,113,113,0.12)', amber: '#FBBF24', amberBg: 'rgba(251,191,36,0.12)', blue: '#7C9BFF' };

export const Matches: React.FC<SceneProps> = ({ text }) => {
  const frame = useCurrentFrame();
  const cards = text.slice(2).map(split);
  const page = usePop(0, 220);
  const cities = (text[1] ?? '').split(',').map((c) => c.trim()).filter(Boolean);
  return (
    <Stage>
      <div
        style={{
          position: 'absolute',
          top: 200,
          left: 60,
          right: 120,
          bottom: 590,
          background: D.page,
          borderRadius: 34,
          border: `2px solid ${D.line}`,
          padding: '30px 30px',
          overflow: 'hidden',
          boxShadow: '0 40px 90px rgba(0,0,0,0.6)',
          transform: `translateY(${(1 - page) * 600}px)`,
          color: D.text,
        }}
      >
        <div style={{ fontSize: 40, fontWeight: 900 }}>Fresh jobs</div>
        <div style={{ display: 'flex', gap: 12, marginTop: 18, flexWrap: 'nowrap', overflow: 'hidden' }}>
          {cities.map((c, i) => (
            <span key={c} style={{ flexShrink: 0, fontSize: 24, fontWeight: 700, padding: '10px 18px', borderRadius: 999, border: `2px solid ${i === 0 ? D.blue : D.line}`, color: i === 0 ? D.blue : D.muted, opacity: usePop(2 + i * 2, 300) }}>
              {c}
            </span>
          ))}
        </div>
        <div style={{ fontSize: 26, fontWeight: 700, color: D.muted, marginTop: 22 }}>{text[0] ?? 'Best match first'}</div>
        {cards.map(([company, posted, scoreText, title, place, fit, have, missing, boost], i) => {
          const s = spring({ frame: frame - 6 - i * 7, fps: 30, config: { damping: 15, stiffness: 240 } });
          const score = Math.round(interpolate(frame, [8 + i * 7, 26 + i * 7], [0, Number(scoreText)], clamp));
          const stretch = fit === 'stretch';
          return (
            <div
              key={i}
              style={{
                marginTop: 18,
                background: D.card,
                border: `2px solid ${D.line}`,
                borderRadius: 26,
                padding: '24px 26px',
                opacity: s,
                transform: `translateY(${(1 - s) * 160}px)`,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ fontSize: 30, fontWeight: 800 }}>{company}</div>
                  <div style={{ fontSize: 22, color: D.muted, fontWeight: 600, marginTop: 2 }}>{posted}</div>
                </div>
                <div style={{ width: 96, height: 96, borderRadius: 48, background: '#1E2230', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  <div style={{ fontSize: 38, fontWeight: 900, color: D.blue, lineHeight: 1 }}>{score}</div>
                  <div style={{ fontSize: 16, color: D.muted, fontWeight: 600 }}>/ 100</div>
                </div>
              </div>
              <div style={{ fontSize: 32, fontWeight: 900, marginTop: 12, textTransform: 'uppercase', letterSpacing: '0.01em' }}>{title}</div>
              <div style={{ fontSize: 24, color: D.muted, fontWeight: 600, marginTop: 4 }}>📍 {place}</div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
                <span style={{ fontSize: 22, fontWeight: 700, padding: '6px 14px', borderRadius: 10, background: stretch ? D.amberBg : D.greenBg, color: stretch ? D.amber : D.green }}>
                  {stretch ? 'Stretch: +1 year' : 'Fits your experience'}
                </span>
                {(have ?? '').split(',').map((h) => (
                  <span key={h} style={{ fontSize: 22, fontWeight: 700, padding: '6px 14px', borderRadius: 10, background: D.greenBg, color: D.green }}>{h.trim()}</span>
                ))}
                <span style={{ fontSize: 22, fontWeight: 700, padding: '6px 14px', borderRadius: 10, background: D.redBg, color: D.red }}>Missing: {missing}</span>
              </div>
              <div style={{ fontSize: 22, fontWeight: 700, marginTop: 12 }}>
                ↗ Biggest boost: {boost?.split('+')[0]}<span style={{ color: D.green }}>+{boost?.split('+')[1]}</span>
              </div>
              <div style={{ display: 'flex', gap: 14, marginTop: 16 }}>
                <div style={{ background: '#fff', color: '#111', fontSize: 24, fontWeight: 800, padding: '12px 40px', borderRadius: 14 }}>Apply ↗</div>
                <div style={{ border: `2px solid ${D.line}`, fontSize: 24, fontWeight: 700, padding: '10px 26px', borderRadius: 14 }}>ⓘ Why</div>
              </div>
            </div>
          );
        })}
      </div>
      <Cue name="whoosh" at={0} volume={0.3} />
      {cards.map((_, i) => (
        <Cue key={i} name="pop" at={8 + i * 7} volume={0.3} />
      ))}
    </Stage>
  );
};

// --- Apply on the company's own careers page -----------------------------------------------------------

export const CompanyApply: React.FC<SceneProps> = ({ text, dur }) => {
  const frame = useCurrentFrame();
  const enter = usePop(0, 220);
  const clickAt = Math.round(dur * 0.55);
  const tag = usePop(clickAt + 4, 320);
  const cx = interpolate(frame, [2, clickAt - 2], [880, 290], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const cy = interpolate(frame, [2, clickAt - 2], [1350, 850], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const press = interpolate(frame, [clickAt - 3, clickAt, clickAt + 4], [0, 1, 0], clamp);
  const ripple = interpolate(frame, [clickAt, clickAt + 14], [0, 1], clamp);
  return (
    <Stage>
      <Window url={text[0] ?? 'careers.orbitpay.com/jobs/1842'} style={{ top: 300, left: 70, right: 130, transform: `translateY(${(1 - enter) * 500}px)` }}>
        <div style={{ padding: '40px 44px 52px', color: K.ink }}>
          <div style={{ fontSize: 30, fontWeight: 800, color: K.blue }}>{text[1] ?? 'Orbit Pay · Careers'}</div>
          <div style={{ fontSize: 54, fontWeight: 900, marginTop: 8, letterSpacing: '-0.02em' }}>{text[2] ?? 'Software Engineer II'}</div>
          <div style={{ fontSize: 28, fontWeight: 600, color: K.muted, marginTop: 6 }}>{text[3] ?? 'Pune · Posted today'}</div>
          {[0.95, 0.82, 0.9, 0.6].map((w, i) => (
            <div key={i} style={{ height: 20, width: `${w * 100}%`, borderRadius: 10, background: K.line, marginTop: i === 0 ? 40 : 20 }} />
          ))}
          <div style={{ position: 'relative', marginTop: 54, display: 'inline-block' }}>
            <div style={{ background: K.blue, color: '#fff', fontSize: 40, fontWeight: 900, padding: '26px 64px', borderRadius: 22, transform: `scale(${1 - press * 0.06})` }}>Apply now</div>
            <div style={{ position: 'absolute', inset: -10, borderRadius: 30, border: `6px solid ${K.blue}`, opacity: 1 - ripple, transform: `scale(${1 + ripple * 0.35})` }} />
          </div>
        </div>
      </Window>
      <Cursor x={cx} y={cy} press={press} />
      <div style={{ position: 'absolute', top: 1170, width: '100%', display: 'flex', justifyContent: 'center', transform: `scale(${tag}) rotate(-2deg)` }}>
        <div style={{ background: K.yellow, color: K.ink, fontWeight: 900, fontSize: 50, padding: '16px 38px', borderRadius: 20 }}>{text[4] ?? 'Straight from the company'}</div>
      </div>
      <Cue name="whoosh" at={0} volume={0.3} />
      <Cue name="pop" at={clickAt} volume={0.6} />
    </Stage>
  );
};
