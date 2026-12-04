import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame } from 'remotion';
import { Cue, Cursor, K, Slam, Stage, Window, clamp, usePop, usePunch, useShake } from './kit';
import type { SceneProps } from './scenes';

// Scenes for the autofill reel: the pain of retyping, the profile Rolesetu already has,
// one click that fills the form, an AI answer built only from the profile, and you submitting.

const split = (s: string): [string, string] => {
  const i = s.indexOf(':');
  return i === -1 ? [s, ''] : [s.slice(0, i), s.slice(i + 1)];
};

/** usePop's curve as a plain function, for items drawn in a loop. */
const popAt = (frame: number, delay: number, stiffness = 260): number =>
  spring({ frame: frame - delay, fps: 30, config: { damping: 13, stiffness, mass: 0.6 } });

const typed = (value: string, p: number): string => value.slice(0, Math.floor(Math.max(0, Math.min(1, p)) * value.length));

const Field: React.FC<{ label: string; value: string; state: 'empty' | 'typing' | 'done'; caret?: boolean; height?: number; size?: number }> = ({
  label,
  value,
  state,
  caret = false,
  height = 76,
  size = 32,
}) => (
  <div>
    <div style={{ fontSize: 24, fontWeight: 700, color: K.muted, marginBottom: 8 }}>{label}</div>
    <div
      style={{
        height,
        borderRadius: 16,
        border: `3px solid ${state === 'done' ? K.green : state === 'typing' ? K.blue : K.line}`,
        background: state === 'done' ? '#F0FDF4' : '#fff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 20px',
        fontSize: size,
        fontWeight: 600,
        color: K.ink,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
      }}
    >
      <span>
        {value}
        {caret && <span style={{ color: K.blue, fontWeight: 400 }}>|</span>}
      </span>
      {state === 'done' && <span style={{ color: K.green, fontWeight: 900, fontSize: size + 4 }}>✓</span>}
    </div>
  </div>
);

// --- Retype: the hook. Someone is already typing the same details by hand on frame 0 ----------

const RETYPE_FIELDS = ['Full name:Aarav Kumar', 'Email:aarav.k@gmail.com', 'Phone:+91 98765 43210'];

export const Retype: React.FC<SceneProps> = ({ text, dur }) => {
  const frame = useCurrentFrame();
  const head = text[0] ?? 'Form #40 this week';
  const num = head.match(/#(\d+)/);
  const target = num ? Number(num[1]) : null;
  const count = target === null ? null : Math.round(interpolate(frame, [0, 14], [target - 7, target], { ...clamp, easing: Easing.out(Easing.cubic) }));
  const label = count === null ? head : head.replace(/#\d+/, `#${count}`);
  const ticks = target === null ? [] : [0, 2, 4, 6, 8, 11, 14];
  const chipPunch = usePunch(ticks, 0.08);
  const fields = (text.length > 3 ? text.slice(3) : RETYPE_FIELDS).map(split);
  // Slow, human typing: each field waits for the one before it.
  const speeds = [1.5, 0.9, 0.8];
  let at = 2;
  const spans = fields.map(([, value], i) => {
    const start = at;
    const len = value.length * (speeds[i] ?? 1.2);
    at += len + 3;
    return { start, end: start + len };
  });
  const lineAt = Math.round(dur * 0.32);
  const againAt = Math.round(dur * 0.6);
  const stamp = usePop(againAt, 420);
  const shake = useShake(againAt, 26, 12);
  const blink = Math.floor(frame / 7) % 2 === 0;
  return (
    <Stage tint={K.red}>
      <div style={{ position: 'absolute', inset: 0, transform: shake }}>
        <div style={{ position: 'absolute', top: 150, width: '100%', display: 'flex', justifyContent: 'center' }}>
          <div style={{ background: K.red, color: '#fff', fontSize: 64, fontWeight: 900, padding: '14px 44px', borderRadius: 999, transform: `scale(${chipPunch})`, letterSpacing: '-0.02em' }}>
            {label}
          </div>
        </div>
        {[2, 1].map((k) => (
          <div
            key={k}
            style={{
              position: 'absolute',
              top: 300 + k * 26,
              left: 90 + k * 22,
              right: 90 - k * 22,
              height: 600,
              borderRadius: 34,
              background: '#fff',
              opacity: 0.12 + (2 - k) * 0.1,
              transform: `rotate(${k === 2 ? 4 : -3}deg)`,
            }}
          />
        ))}
        <Window url="careers.nimbuslabs.com/apply" style={{ top: 290, left: 80, right: 80 }}>
          <div style={{ padding: '26px 38px 40px', color: K.ink }}>
            <div style={{ fontSize: 38, fontWeight: 900 }}>Apply: Frontend Engineer</div>
            {fields.map(([name, value], i) => {
              const { start, end } = spans[i];
              const p = interpolate(frame, [start, end], [0, 1], clamp);
              const active = frame >= start && frame < end + 3 && (i === fields.length - 1 || frame < spans[i + 1].start);
              return (
                <div key={name} style={{ marginTop: 22 }}>
                  <Field label={name} value={typed(value, p)} state={active ? 'typing' : 'empty'} caret={active && blink} />
                </div>
              );
            })}
          </div>
        </Window>
        {frame >= lineAt && <Slam words={text[1] ?? 'Same name. Same email.'} size={76} top={980} delay={lineAt} />}
        <div
          style={{
            position: 'absolute',
            top: 1110,
            left: 0,
            right: 0,
            display: 'flex',
            justifyContent: 'center',
            transform: `scale(${2.4 - 1.4 * stamp}) rotate(-5deg)`,
            opacity: interpolate(stamp, [0, 0.15], [0, 1], clamp),
          }}
        >
          <div style={{ background: K.yellow, color: K.ink, fontSize: 170, fontWeight: 900, letterSpacing: '-0.04em', padding: '0 60px', borderRadius: 30 }}>{text[2] ?? 'AGAIN.'}</div>
        </div>
      </div>
      <Cue name="slam" at={againAt} volume={0.85} />
    </Stage>
  );
};

// --- Questions: the ones every form repeats pile up, and the worst lands last --------------------

export const Questions: React.FC<SceneProps> = ({ text, dur }) => {
  const frame = useCurrentFrame();
  const qs = text.slice(1);
  const rest = qs.slice(0, -1);
  const last = qs[qs.length - 1] ?? 'Why do you want to join us?';
  const finalAt = Math.round(dur * 0.52);
  const per = Math.max(4, Math.floor((finalAt - 6) / Math.max(1, rest.length)));
  const times = rest.map((_, i) => 3 + i * per);
  const punch = usePunch(times, 0.025);
  const final = usePop(finalAt, 340);
  const shake = useShake(finalAt, 22, 12);
  const dim = interpolate(frame, [finalAt, finalAt + 6], [1, 0.35], clamp);
  return (
    <Stage tint={K.amber}>
      <div style={{ position: 'absolute', inset: 0, transform: `${shake} scale(${punch})` }}>
        <Slam words={text[0] ?? 'Every form asks'} size={66} top={170} color="rgba(255,255,255,0.92)" />
        {rest.map((q, i) => {
          const s = popAt(frame, times[i], 300);
          const fromLeft = i % 2 === 0;
          return (
            <div
              key={q}
              style={{
                position: 'absolute',
                top: 330 + i * 122,
                left: fromLeft ? 90 : 170,
                right: fromLeft ? 170 : 90,
                padding: '22px 32px',
                borderRadius: 24,
                background: '#fff',
                color: K.ink,
                fontSize: 42,
                fontWeight: 800,
                boxShadow: '0 16px 40px rgba(0,0,0,0.45)',
                transform: `translateX(${(1 - s) * (fromLeft ? -1000 : 1000)}px) rotate(${fromLeft ? -2 : 2}deg)`,
                opacity: dim,
                filter: `blur(${(1 - dim) * 4}px)`,
              }}
            >
              {q}
            </div>
          );
        })}
        <div
          style={{
            position: 'absolute',
            top: 910,
            left: 70,
            right: 70,
            padding: '40px 46px',
            borderRadius: 34,
            background: K.yellow,
            color: K.ink,
            fontSize: 62,
            fontWeight: 900,
            lineHeight: 1.05,
            letterSpacing: '-0.03em',
            textAlign: 'center',
            boxShadow: '0 30px 90px rgba(255,210,31,0.35)',
            transform: `scale(${2 - final}) rotate(-2deg)`,
            opacity: interpolate(final, [0, 0.2], [0, 1], clamp),
          }}
        >
          {last}
        </div>
      </div>
      {times.map((t) => (
        <Cue key={t} name="pop" at={t} volume={0.3} />
      ))}
      <Cue name="slam" at={finalAt} volume={0.8} />
    </Stage>
  );
};

// --- Knows: the profile Rolesetu read from the resume, with saved answers ------------------------

export const Knows: React.FC<SceneProps> = ({ text }) => {
  const frame = useCurrentFrame();
  const card = usePop(4, 240);
  const name = text[1] ?? 'Aarav Kumar';
  const skills = (text[3] ?? 'React,TypeScript,Next.js,Node.js').split(',').map((s) => s.trim());
  const answers = text.slice(4).map(split);
  const scan = interpolate(frame, [8, 30], [0, 100], clamp);
  const skillAt = (i: number) => 12 + i * 3;
  const answerAt = (i: number) => 12 + skills.length * 3 + 3 + i * 4;
  return (
    <Stage tint={K.blue}>
      <Slam words={text[0] ?? 'Rolesetu already knows you'} size={86} top={160} />
      <div
        style={{
          position: 'absolute',
          top: 440,
          left: 80,
          right: 80,
          background: '#fff',
          borderRadius: 38,
          padding: '40px 44px 46px',
          color: K.ink,
          overflow: 'hidden',
          boxShadow: '0 40px 90px rgba(0,0,0,0.55), 0 0 80px rgba(59,91,255,0.35)',
          transform: `translateY(${(1 - card) * 600}px) scale(${0.92 + 0.08 * card})`,
        }}
      >
        <div style={{ display: 'inline-block', background: '#EEF2FF', color: K.blue, fontSize: 26, fontWeight: 800, padding: '8px 20px', borderRadius: 999 }}>
          ✓ Read from your resume
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 26, marginTop: 28 }}>
          <div style={{ width: 110, height: 110, borderRadius: 55, background: K.blue, color: '#fff', fontSize: 56, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {name[0]}
          </div>
          <div>
            <div style={{ fontSize: 52, fontWeight: 900, letterSpacing: '-0.02em' }}>{name}</div>
            <div style={{ fontSize: 30, fontWeight: 600, color: K.muted }}>{text[2] ?? 'Frontend Engineer · 2 years'}</div>
          </div>
        </div>
        <div style={{ marginTop: 34, fontSize: 24, fontWeight: 800, color: K.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Skills</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 14 }}>
          {skills.map((s, i) => {
            const p = popAt(frame, skillAt(i), 320);
            return (
              <div key={s} style={{ background: K.soft, border: `2px solid ${K.line}`, fontSize: 32, fontWeight: 800, padding: '10px 24px', borderRadius: 999, transform: `scale(${p})` }}>
                {s}
              </div>
            );
          })}
        </div>
        {answers.length > 0 && (
          <>
            <div style={{ marginTop: 34, fontSize: 24, fontWeight: 800, color: K.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Saved answers</div>
            {answers.map(([q, a], i) => {
              const p = popAt(frame, answerAt(i), 300);
              return (
                <div
                  key={q}
                  style={{
                    marginTop: 14,
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 32,
                    fontWeight: 700,
                    padding: '16px 24px',
                    borderRadius: 18,
                    background: K.greenBg,
                    opacity: p,
                    transform: `translateX(${(1 - p) * 120}px)`,
                  }}
                >
                  <span style={{ color: K.ink }}>{q}</span>
                  <span style={{ color: K.green, fontWeight: 900 }}>{a}</span>
                </div>
              );
            })}
          </>
        )}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: `${scan}%`,
            height: 120,
            marginTop: -60,
            background: 'linear-gradient(180deg, transparent, rgba(59,91,255,0.22), transparent)',
            opacity: scan >= 100 ? 0 : 1,
          }}
        />
      </div>
      <Cue name="whoosh" at={4} volume={0.35} />
      {skills.map((s, i) => (
        <Cue key={s} name="pop" at={skillAt(i)} volume={0.18} />
      ))}
      {answers.map(([q], i) => (
        <Cue key={q} name="pop" at={answerAt(i)} volume={0.22} />
      ))}
    </Stage>
  );
};

// --- OneClick: the payoff. One press and the whole form fills in a cascade ------------------------

export const OneClick: React.FC<SceneProps> = ({ text }) => {
  const frame = useCurrentFrame();
  const fields = text.slice(1).map(split);
  const clickAt = 13;
  const fillAt = clickAt + 3;
  const stagger = 3;
  const fillLen = 5;
  const lastDone = fillAt + (fields.length - 1) * stagger + fillLen;
  const stampAt = lastDone + 3;
  const stamp = usePop(stampAt, 400);
  const punch = usePunch([clickAt + 1, stampAt], 0.05);
  const enter = usePop(0, 240);
  const cx = interpolate(frame, [0, clickAt - 2], [900, 560], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const cy = interpolate(frame, [0, clickAt - 2], [1450, 1085], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const press = interpolate(frame, [clickAt - 3, clickAt, clickAt + 3], [0, 1, 0], clamp);
  const flash = interpolate(frame, [clickAt, clickAt + 5], [0.4, 0], clamp);
  const filled = fields.filter((_, i) => frame >= fillAt + i * stagger + fillLen).length;
  const done = filled === fields.length;
  return (
    <Stage tint={K.green}>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${punch})` }}>
        <Window url="careers.nimbuslabs.com/apply" style={{ top: 170, left: 60, right: 60, transform: `translateY(${(1 - enter) * 500}px)` }}>
          <div style={{ padding: '24px 34px 36px', color: K.ink }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: 36, fontWeight: 900 }}>Apply: Frontend Engineer</div>
            </div>
            <div
              style={{
                marginTop: 12,
                display: 'inline-block',
                background: done ? K.green : K.greenBg,
                color: done ? '#fff' : K.green,
                fontWeight: 800,
                fontSize: 26,
                padding: '8px 20px',
                borderRadius: 999,
              }}
            >
              ⚡ Autofill · {filled}/{fields.length} filled
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 24, rowGap: 18, marginTop: 18 }}>
              {fields.map(([label, value], i) => {
                const start = fillAt + i * stagger;
                const p = interpolate(frame, [start, start + fillLen], [0, 1], clamp);
                return (
                  <Field key={label} label={label} value={typed(value, p)} state={p >= 1 ? 'done' : p > 0 ? 'typing' : 'empty'} height={70} size={27} />
                );
              })}
            </div>
          </div>
        </Window>
        <div style={{ position: 'absolute', top: 1040, width: '100%', display: 'flex', justifyContent: 'center' }}>
          <div
            style={{
              background: frame >= clickAt ? K.green : K.blue,
              color: '#fff',
              fontSize: 54,
              fontWeight: 900,
              padding: '26px 64px',
              borderRadius: 999,
              boxShadow: `0 24px 70px ${frame >= clickAt ? 'rgba(22,163,74,0.55)' : 'rgba(59,91,255,0.6)'}`,
              transform: `scale(${1 - press * 0.08})`,
            }}
          >
            {frame >= clickAt ? (done ? `✓ ${fields.length} fields filled` : 'Filling…') : '⚡ Autofill'}
          </div>
        </div>
        {frame < clickAt + 10 && <Cursor x={cx} y={cy} press={press} />}
        <div
          style={{
            position: 'absolute',
            top: 500,
            left: 0,
            right: 0,
            display: 'flex',
            justifyContent: 'center',
            transform: `scale(${2.4 - 1.4 * stamp}) rotate(-6deg)`,
            opacity: interpolate(stamp, [0, 0.15], [0, 1], clamp),
          }}
        >
          <div style={{ background: K.yellow, color: K.ink, fontSize: 190, fontWeight: 900, letterSpacing: '-0.04em', padding: '0 64px', borderRadius: 34, border: '10px solid #fff', boxShadow: '0 30px 90px rgba(0,0,0,0.5)' }}>
            {text[0] ?? '1 CLICK'}
          </div>
        </div>
      </div>
      <div style={{ position: 'absolute', inset: 0, background: '#fff', opacity: flash, pointerEvents: 'none' }} />
      <Cue name="pop" at={clickAt} volume={0.6} />
      {fields.map((_, i) => (
        <Cue key={i} name="pop" at={fillAt + i * stagger + fillLen} volume={0.16} />
      ))}
      <Cue name="ding" at={lastDone} volume={0.55} />
      <Cue name="slam" at={stampAt} volume={0.7} />
    </Stage>
  );
};

// --- AiWrite: "Write with AI" answers the open question, using only facts from the profile -------

type Segment = { text: string; fact: number | null };

const segmentsOf = (answer: string, facts: string[]): Segment[] => {
  const marks = facts
    .map((f, i) => ({ i, at: answer.indexOf(f), len: f.length }))
    .filter((m) => m.at >= 0)
    .sort((a, b) => a.at - b.at);
  const out: Segment[] = [];
  let pos = 0;
  for (const m of marks) {
    if (m.at < pos) continue;
    if (m.at > pos) out.push({ text: answer.slice(pos, m.at), fact: null });
    out.push({ text: answer.slice(m.at, m.at + m.len), fact: m.i });
    pos = m.at + m.len;
  }
  if (pos < answer.length) out.push({ text: answer.slice(pos), fact: null });
  return out;
};

export const AiWrite: React.FC<SceneProps> = ({ text, dur }) => {
  const frame = useCurrentFrame();
  const question = text[0] ?? 'Why do you want to join Nimbus Labs?';
  const answer = text[1] ?? '';
  const facts = text.slice(2);
  const clickAt = 11;
  const writeAt = clickAt + 7;
  const writeEnd = writeAt + Math.max(30, Math.round(dur * 0.45));
  const shown = Math.floor(interpolate(frame, [writeAt, writeEnd], [0, answer.length], clamp));
  const enter = usePop(0, 240);
  const cx = interpolate(frame, [0, clickAt - 2], [860, 330], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const cy = interpolate(frame, [0, clickAt - 2], [1350, 905], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const press = interpolate(frame, [clickAt - 3, clickAt, clickAt + 3], [0, 1, 0], clamp);
  const segments = segmentsOf(answer, facts);
  const litAt = facts.map((f) => {
    const at = answer.indexOf(f);
    if (at < 0) return Infinity;
    return writeAt + ((at + f.length) / Math.max(1, answer.length)) * (writeEnd - writeAt);
  });
  const writing = frame >= clickAt && shown < answer.length;
  const dots = '.'.repeat(1 + (Math.floor(frame / 5) % 3));
  let left = shown;
  return (
    <Stage tint={K.violet}>
      <Window url="careers.nimbuslabs.com/apply" style={{ top: 170, left: 60, right: 60, transform: `translateY(${(1 - enter) * 500}px)` }}>
        <div style={{ padding: '26px 36px 34px', color: K.ink }}>
          <div style={{ fontSize: 26, fontWeight: 700, color: K.muted }}>Frontend Engineer · Nimbus Labs</div>
          <div style={{ fontSize: 42, fontWeight: 900, marginTop: 8, letterSpacing: '-0.02em' }}>{question}</div>
          <div
            style={{
              marginTop: 20,
              height: 430,
              borderRadius: 18,
              border: `3px solid ${shown >= answer.length && answer ? K.green : writing ? K.violet : K.line}`,
              padding: '20px 24px',
              fontSize: 32,
              lineHeight: 1.45,
              fontWeight: 500,
              color: K.ink,
              overflow: 'hidden',
            }}
          >
            {segments.map((seg, i) => {
              if (left <= 0) return null;
              const part = seg.text.slice(0, left);
              left -= part.length;
              const lit = seg.fact !== null && part.length === seg.text.length;
              return (
                <span key={i} style={lit ? { background: K.yellow, borderRadius: 8, padding: '0 6px', fontWeight: 800 } : undefined}>
                  {part}
                </span>
              );
            })}
            {writing && frame >= writeAt && <span style={{ color: K.violet }}>▍</span>}
          </div>
          <div style={{ marginTop: 18, display: 'flex', alignItems: 'center', gap: 18 }}>
            <div
              style={{
                background: frame >= clickAt ? (writing ? K.violet : K.green) : K.violet,
                color: '#fff',
                fontSize: 32,
                fontWeight: 800,
                padding: '14px 30px',
                borderRadius: 999,
                transform: `scale(${1 - press * 0.1})`,
                boxShadow: '0 12px 30px rgba(139,92,246,0.45)',
              }}
            >
              {frame < clickAt ? '✨ Write with AI' : writing ? `Writing${dots}` : '✓ Filled in'}
            </div>
            {frame >= clickAt && !writing && <div style={{ fontSize: 28, fontWeight: 700, color: K.muted }}>edit anything</div>}
          </div>
        </div>
      </Window>
      {frame < clickAt + 8 && <Cursor x={cx} y={cy} press={press} />}
      <div style={{ position: 'absolute', top: 1060, left: 60, right: 60, textAlign: 'center' }}>
        <div style={{ color: '#fff', fontSize: 40, fontWeight: 900, opacity: interpolate(frame, [writeAt, writeAt + 6], [0, 1], clamp) }}>
          {text.length > 2 ? 'Only from your profile' : ''}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 16, marginTop: 20 }}>
          {facts.map((f, i) => {
            const lit = frame >= litAt[i];
            return (
              <div
                key={f}
                style={{
                  fontSize: 32,
                  fontWeight: 800,
                  padding: '12px 26px',
                  borderRadius: 999,
                  background: lit ? K.green : 'rgba(255,255,255,0.1)',
                  color: lit ? '#fff' : 'rgba(255,255,255,0.55)',
                  border: `2px solid ${lit ? K.green : 'rgba(255,255,255,0.2)'}`,
                  transform: `scale(${lit ? 1 + 0.12 * Math.max(0, 1 - (frame - litAt[i]) / 6) : 1})`,
                  opacity: interpolate(frame, [writeAt, writeAt + 6], [0, 1], clamp),
                }}
              >
                {lit ? '✓ ' : ''}
                {f}
              </div>
            );
          })}
        </div>
      </div>
      <Cue name="pop" at={clickAt} volume={0.5} />
      {litAt.filter(Number.isFinite).map((t, i) => (
        <Cue key={i} name="ding" at={Math.ceil(t)} volume={0.25} />
      ))}
    </Stage>
  );
};

// --- YouSubmit: the cursor labelled YOU presses Submit. Rolesetu never does -----------------------

export const YouSubmit: React.FC<SceneProps> = ({ text, dur }) => {
  const frame = useCurrentFrame();
  const clickAt = Math.round(dur * 0.5);
  const press = interpolate(frame, [clickAt - 3, clickAt, clickAt + 3], [0, 1, 0], clamp);
  const you = usePop(clickAt + 2, 380);
  const punch = usePunch([clickAt + 2], 0.06);
  const cx = interpolate(frame, [4, clickAt - 2], [860, 600], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const cy = interpolate(frame, [4, clickAt - 2], [1400, 720], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const clicked = frame >= clickAt;
  const notes = text.slice(2);
  return (
    <Stage tint={K.blue}>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${punch})` }}>
        <Slam words={text[0] ?? 'It never submits.'} size={96} top={200} />
        <div style={{ position: 'absolute', top: 600, width: '100%', display: 'flex', justifyContent: 'center' }}>
          <div
            style={{
              background: clicked ? K.green : K.blue,
              color: '#fff',
              fontSize: 76,
              fontWeight: 900,
              padding: '36px 120px',
              borderRadius: 32,
              boxShadow: `0 30px 80px ${clicked ? 'rgba(22,163,74,0.55)' : 'rgba(59,91,255,0.55)'}`,
              transform: `scale(${1 - press * 0.08})`,
            }}
          >
            {clicked ? '✓ Submitted' : 'Submit'}
          </div>
        </div>
        {!clicked || frame < clickAt + 8 ? (
          <>
            <Cursor x={cx} y={cy} press={press} />
            <div style={{ position: 'absolute', left: cx + 50, top: cy + 60, background: K.yellow, color: K.ink, fontSize: 34, fontWeight: 900, padding: '6px 18px', borderRadius: 12 }}>YOU</div>
          </>
        ) : null}
        <div
          style={{
            position: 'absolute',
            top: 840,
            width: '100%',
            textAlign: 'center',
            color: K.yellow,
            fontSize: 170,
            fontWeight: 900,
            letterSpacing: '-0.05em',
            transform: `scale(${1.6 - 0.6 * you})`,
            opacity: interpolate(you, [0, 0.2], [0, 1], clamp),
            textShadow: '0 0 60px rgba(255,210,31,0.4)',
          }}
        >
          {text[1] ?? 'You do.'}
        </div>
        <div style={{ position: 'absolute', top: 1080, left: 90, right: 90, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
          {notes.map((n, i) => {
            const p = popAt(frame, clickAt + 9 + i * 5, 300);
            return (
              <div key={n} style={{ background: 'rgba(255,255,255,0.12)', border: '2px solid rgba(255,255,255,0.2)', color: '#fff', fontSize: 38, fontWeight: 800, padding: '14px 32px', borderRadius: 999, transform: `scale(${p})` }}>
                <span style={{ color: '#4ADE80' }}>✓</span> {n}
              </div>
            );
          })}
        </div>
      </div>
      <Cue name="whoosh" at={0} volume={0.3} />
      <Cue name="ding" at={clickAt + 2} volume={0.7} />
      {notes.map((n, i) => (
        <Cue key={n} name="pop" at={clickAt + 9 + i * 5} volume={0.25} />
      ))}
    </Stage>
  );
};
