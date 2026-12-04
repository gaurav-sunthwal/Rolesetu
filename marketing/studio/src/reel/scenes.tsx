import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Cue, Cursor, K, Ring, Slam, Stage, Window, clamp, usePop, usePunch, useShake } from './kit';
import { CompanyApply, Fresh, Matches, Sources, Stale } from './scenes-jobs';
import { Signup, Stop } from './scenes-signup';
import { AiWrite, Knows, OneClick, Questions, Retype, YouSubmit } from './scenes-autofill';

export type SceneProps = { text: string[]; dur: number };

const split = (s: string): [string, string] => {
  const i = s.lastIndexOf(':');
  return i === -1 ? [s, ''] : [s.slice(0, i), s.slice(i + 1)];
};

// --- 1. Hook: the counter is already running on frame 0 -------------------------

const REJECTIONS = [
  'Unfortunately, we have decided to move forward…',
  'Thank you for your interest. However…',
  'We regret to inform you…',
  'After careful review, we will not be proceeding…',
  'The position has been filled.',
  'We have chosen other candidates…',
];

export const Hook: React.FC<SceneProps> = ({ text, dur }) => {
  const frame = useCurrentFrame();
  // A number counts up; words (the script may open with "Applied everywhere") just show.
  const raw = (text[0] ?? '147').trim();
  const target = /^\d+$/.test(raw) ? Number(raw) : null;
  const count =
    target === null ? raw : Math.round(interpolate(frame, [0, 20], [target * 0.55, target], { ...clamp, easing: Easing.out(Easing.cubic) }));
  const bigSize = target === null ? Math.max(96, Math.min(200, Math.round(1400 / Math.max(raw.length, 1)))) : 330;
  const slamAt = Math.round(dur * 0.5);
  const shake = useShake(slamAt, 26, 12);
  const zero = usePop(slamAt, 380);
  return (
    <Stage tint={K.red}>
      <div style={{ position: 'absolute', inset: 0, transform: shake }}>
        {REJECTIONS.map((r, i) => {
          const at = i * 4;
          const s = spring({ frame: frame - at, fps: 30, config: { damping: 15, stiffness: 240 } });
          const fromLeft = i % 2 === 0;
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                top: 640 + i * 105,
                left: 80,
                right: 160,
                padding: '22px 30px',
                borderRadius: 24,
                background: '#fff',
                color: K.ink,
                fontSize: 30,
                fontWeight: 600,
                boxShadow: '0 16px 40px rgba(0,0,0,0.45)',
                transform: `translateX(${(1 - s) * (fromLeft ? -900 : 900)}px) translateY(${interpolate(frame, [slamAt, slamAt + 10], [0, 700 + i * 60], { ...clamp, easing: Easing.in(Easing.cubic) })}px) rotate(${(i % 3 - 1) * 2.2 + interpolate(frame, [slamAt, slamAt + 10], [0, (i % 2 ? 1 : -1) * 14], clamp)}deg)`,
                opacity: interpolate(frame, [slamAt + 4, slamAt + 10], [1, 0], clamp),
                display: 'flex',
                gap: 18,
                alignItems: 'center',
              }}
            >
              <span style={{ color: K.red, fontWeight: 900, fontSize: 34 }}>✕</span>
              {r}
            </div>
          );
        })}
        <div style={{ position: 'absolute', top: 210, width: '100%', textAlign: 'center', color: '#fff' }}>
          <div style={{ fontSize: bigSize, fontWeight: 900, letterSpacing: '-0.05em', lineHeight: 0.95, padding: '0 50px' }}>{count}</div>
          <div style={{ fontSize: 64, fontWeight: 800, opacity: 0.9 }}>{text[1] ?? 'applications'}</div>
        </div>
        <div
          style={{
            position: 'absolute',
            top: 860,
            left: 0,
            right: 0,
            display: 'flex',
            justifyContent: 'center',
            transform: `scale(${2.2 - 1.2 * zero}) rotate(-4deg)`,
            opacity: interpolate(zero, [0, 0.2], [0, 1], clamp),
          }}
        >
          <div style={{ background: K.red, color: '#fff', fontSize: 96, fontWeight: 900, padding: '14px 44px', borderRadius: 24, letterSpacing: '-0.03em', textTransform: 'uppercase' }}>
            {text[2] ?? '0 interviews'}
          </div>
        </div>
      </div>
      <Cue name="slam" at={slamAt} volume={0.8} />
    </Stage>
  );
};

// --- 2. Blind ---------------------------------------------------------------------------

export const Blind: React.FC<SceneProps> = ({ text, dur }) => {
  const frame = useCurrentFrame();
  const second = Math.round(dur * 0.42);
  const sharp = interpolate(frame, [second + 8, second + 20], [22, 0], clamp);
  const word = usePop(second + 6, 300);
  const punch = usePunch([second + 6]);
  return (
    <Stage tint={K.violet}>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${punch})` }}>
        <Slam words={text[0] ?? "You're not unqualified."} size={88} top={420} stagger={2} color="rgba(255,255,255,0.92)" />
        {frame >= second && <Slam words={text[1] ?? "You're applying"} size={96} top={760} delay={second} />}
        <div
          style={{
            position: 'absolute',
            top: 880,
            width: '100%',
            textAlign: 'center',
            fontSize: 230,
            fontWeight: 900,
            letterSpacing: '-0.05em',
            color: K.yellow,
            filter: `blur(${sharp}px)`,
            opacity: interpolate(word, [0, 0.2], [0, 1], clamp),
            transform: `scale(${1.4 - 0.4 * word})`,
            textShadow: '0 0 60px rgba(255,210,31,0.45)',
          }}
        >
          {text[2] ?? 'BLIND'}
        </div>
      </div>
      <Cue name="whoosh" at={second} volume={0.35} />
    </Stage>
  );
};

// --- 3. A job page; the score pops next to Apply --------------------------------------------

export const JobPage: React.FC<SceneProps> = ({ text, dur }) => {
  const frame = useCurrentFrame();
  const enter = usePop(0, 200);
  const popAt = Math.round(dur * 0.55);
  const badge = usePop(popAt, 360);
  const score = interpolate(frame, [popAt, popAt + 14], [0, Number(text[2] ?? 62)], clamp);
  const zoom = interpolate(frame, [popAt - 6, popAt + 10], [1, 1.24], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const cx = interpolate(frame, [4, popAt - 4], [860, 640], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const cy = interpolate(frame, [4, popAt - 4], [520, 1035], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  return (
    <Stage>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${zoom})`, transformOrigin: '36% 55%' }}>
        <Window url="careers.nimbuslabs.com/jobs/frontend" style={{ top: 330, left: 60, right: 120, height: 900, transform: `translateY(${(1 - enter) * 500}px)`, opacity: enter }}>
          <div style={{ padding: '44px 46px', color: K.ink }}>
            <div style={{ display: 'flex', gap: 26, alignItems: 'center' }}>
              <div style={{ width: 96, height: 96, borderRadius: 24, background: '#111827', color: '#fff', fontSize: 52, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>N</div>
              <div>
                <div style={{ fontSize: 50, fontWeight: 900, letterSpacing: '-0.02em' }}>{text[0] ?? 'Frontend Engineer'}</div>
                <div style={{ fontSize: 28, color: K.muted, fontWeight: 600, marginTop: 4 }}>{text[1] ?? 'Nimbus Labs · Bengaluru'}</div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 12, marginTop: 34, flexWrap: 'wrap' }}>
              {['React', 'TypeScript', 'Docker', 'AWS', '2+ yrs'].map((t) => (
                <span key={t} style={{ background: K.soft, borderRadius: 999, padding: '10px 22px', fontSize: 26, fontWeight: 700, color: '#374151' }}>{t}</span>
              ))}
            </div>
            {[0.95, 0.88, 0.7, 0.92, 0.6].map((w, i) => (
              <div key={i} style={{ height: 22, width: `${w * 100}%`, borderRadius: 11, background: K.line, marginTop: i === 0 ? 46 : 22 }} />
            ))}
            <div style={{ display: 'flex', gap: 22, alignItems: 'center', marginTop: 70 }}>
              <div style={{ background: K.blue, color: '#fff', fontSize: 38, fontWeight: 800, padding: '24px 60px', borderRadius: 20 }}>Apply</div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 16,
                  padding: '10px 26px 10px 10px',
                  borderRadius: 999,
                  background: '#fff',
                  boxShadow: `0 0 0 4px ${K.yellow}, 0 18px 40px rgba(59,91,255,0.35)`,
                  transform: `scale(${badge})`,
                  transformOrigin: 'left center',
                }}
              >
                <Ring value={score} size={96} stroke={9} />
                <div style={{ fontSize: 30, fontWeight: 800, color: K.ink, lineHeight: 1.1 }}>
                  Your
                  <br />
                  match
                </div>
              </div>
            </div>
          </div>
        </Window>
        <Cursor x={cx} y={cy} press={interpolate(frame, [popAt - 4, popAt, popAt + 4], [0, 1, 0], clamp)} />
      </div>
      <Cue name="whoosh" at={0} volume={0.3} />
      <Cue name="pop" at={popAt} volume={0.7} />
    </Stage>
  );
};

// --- 4. The side panel: every skill judged -------------------------------------------------------

const STATE = {
  strong: { fg: K.green, bg: K.greenBg, mark: '✓', label: 'Strong' },
  partial: { fg: K.amber, bg: K.amberBg, mark: '~', label: 'Partial' },
  missing: { fg: K.red, bg: K.redBg, mark: '✕', label: 'Missing' },
} as const;

export const Panel: React.FC<SceneProps> = ({ text, dur }) => {
  const frame = useCurrentFrame();
  const slide = usePop(0, 220);
  const rows = text.map(split) as [string, keyof typeof STATE][];
  const focus = rows.findIndex(([, s]) => s === 'missing');
  const focusAt = Math.round(dur * 0.62);
  const punch = usePunch([focusAt]);
  return (
    <Stage>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${punch})` }}>
        <div
          style={{
            position: 'absolute',
            top: 250,
            left: 80,
            right: 140,
            background: '#fff',
            borderRadius: 34,
            padding: '36px 40px',
            boxShadow: '0 40px 90px rgba(0,0,0,0.55)',
            transform: `translateX(${(1 - slide) * 900}px)`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 24, marginBottom: 26 }}>
            <Ring value={62} size={110} stroke={10} />
            <div>
              <div style={{ fontSize: 40, fontWeight: 900, color: K.ink }}>Match score</div>
              <div style={{ fontSize: 26, fontWeight: 600, color: K.muted }}>Frontend Engineer · Nimbus Labs</div>
            </div>
          </div>
          {rows.map(([skill, state], i) => {
            const st = STATE[state] ?? STATE.partial;
            const s = spring({ frame: frame - 2 - i * 3, fps: 30, config: { damping: 14, stiffness: 300 } });
            const isFocus = i === focus && frame >= focusAt;
            return (
              <div
                key={skill}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 22,
                  padding: '18px 20px',
                  marginTop: 10,
                  borderRadius: 20,
                  background: isFocus ? st.bg : 'transparent',
                  boxShadow: isFocus ? `0 0 0 4px ${st.fg}` : 'none',
                  opacity: s,
                  transform: `translateX(${(1 - s) * 80}px) scale(${isFocus ? 1.04 : 1})`,
                }}
              >
                <div style={{ width: 58, height: 58, borderRadius: 29, background: st.bg, color: st.fg, fontSize: 32, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{st.mark}</div>
                <div style={{ flex: 1, fontSize: 40, fontWeight: 800, color: K.ink }}>{skill}</div>
                <div style={{ fontSize: 28, fontWeight: 800, color: st.fg }}>{st.label}</div>
              </div>
            );
          })}
        </div>
      </div>
      <Cue name="whoosh" at={0} volume={0.3} />
      <Cue name="pop" at={focusAt} volume={0.5} />
    </Stage>
  );
};

// --- 5. The resume line gets the job's words, in its own font -------------------------------------

export const Resume: React.FC<SceneProps> = ({ text, dur }) => {
  const frame = useCurrentFrame();
  const enter = usePop(0, 220);
  const swapAt = Math.round(dur * 0.22);
  const typeAt = Math.round(dur * 0.42);
  const badgeAt = Math.round(dur * 0.7);
  const typed = ', Docker'.slice(0, Math.max(0, Math.floor((frame - typeAt) / 2)));
  const swapped = frame >= swapAt;
  const badge = usePop(badgeAt, 320);
  const zoom = interpolate(frame, [0, dur], [1.05, 1.18], clamp);
  const serif = 'Georgia, "Times New Roman", serif';
  return (
    <Stage>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${zoom})`, transformOrigin: '50% 45%' }}>
        <div
          style={{
            position: 'absolute',
            top: 300,
            left: 80,
            right: 140,
            background: '#FFFEFB',
            borderRadius: 14,
            padding: '56px 56px',
            color: '#1F2937',
            fontFamily: serif,
            boxShadow: '0 40px 90px rgba(0,0,0,0.55)',
            transform: `translateY(${(1 - enter) * 400}px) rotate(-1.2deg)`,
          }}
        >
          <div style={{ fontSize: 50, fontWeight: 700 }}>Aarav Kumar</div>
          <div style={{ fontSize: 24, color: '#6B7280', marginTop: 6 }}>aarav.k@gmail.com · Bengaluru</div>
          <div style={{ fontSize: 26, letterSpacing: '0.16em', fontWeight: 700, marginTop: 40, borderBottom: '2px solid #1F2937', paddingBottom: 8 }}>SKILLS</div>
          <div style={{ fontSize: 32, marginTop: 20, lineHeight: 1.6 }}>
            <b>Languages:</b> JavaScript, TypeScript, Python
            <br />
            <b>Tools:</b> React, Node.js,{' '}
            <span
              style={{
                background: swapped ? 'rgba(255,210,31,0.55)' : 'transparent',
                borderRadius: 6,
                padding: '0 4px',
              }}
            >
              {swapped ? 'PostgreSQL' : 'Postgres'}
            </span>
            , Git
            <span style={{ background: 'rgba(255,210,31,0.55)', borderRadius: 6 }}>{typed}</span>
            {frame >= typeAt && frame < typeAt + 18 && <span style={{ borderLeft: '3px solid #1F2937', marginLeft: 2 }} />}
          </div>
          <div style={{ fontSize: 26, letterSpacing: '0.16em', fontWeight: 700, marginTop: 36, borderBottom: '2px solid #1F2937', paddingBottom: 8 }}>EXPERIENCE</div>
          {[0.9, 0.75, 0.82].map((w, i) => (
            <div key={i} style={{ height: 18, width: `${w * 100}%`, background: '#E5E7EB', borderRadius: 9, marginTop: 20 }} />
          ))}
        </div>
        <div
          style={{
            position: 'absolute',
            top: 1150,
            left: 0,
            right: 60,
            display: 'flex',
            justifyContent: 'center',
            transform: `scale(${badge}) rotate(2deg)`,
          }}
        >
          <div style={{ background: K.yellow, color: K.ink, fontFamily: K.font, fontSize: 56, fontWeight: 900, padding: '18px 40px', borderRadius: 22, letterSpacing: '-0.02em' }}>
            {text[0] ?? 'Same fonts. Same layout.'}
          </div>
        </div>
      </div>
      <Cue name="whoosh" at={0} volume={0.3} />
      <Cue name="pop" at={swapAt} volume={0.45} />
      <Cue name="pop" at={badgeAt} volume={0.6} />
    </Stage>
  );
};

// --- 6. Autofill: the form fills itself, fast --------------------------------------------------------

export const Autofill: React.FC<SceneProps> = ({ text, dur }) => {
  const frame = useCurrentFrame();
  const enter = usePop(0, 220);
  const fields = text.map(split);
  const per = Math.max(3, Math.floor((dur * 0.6) / Math.max(1, fields.length)));
  const filled = fields.filter((_, i) => frame >= 6 + i * per + per).length;
  return (
    <Stage>
      <Window url="jobs.nimbuslabs.com/apply" style={{ top: 250, left: 70, right: 130, transform: `translateY(${(1 - enter) * 500}px)` }}>
        <div style={{ padding: '30px 40px 40px', color: K.ink }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: 40, fontWeight: 900 }}>Apply: Frontend Engineer</div>
          </div>
          <div style={{ marginTop: 14, display: 'inline-block', background: K.greenBg, color: K.green, fontWeight: 800, fontSize: 28, padding: '8px 20px', borderRadius: 999 }}>
            ⚡ Autofill · {filled}/{fields.length} filled
          </div>
          {fields.map(([label, value], i) => {
            const start = 6 + i * per;
            const p = interpolate(frame, [start, start + per], [0, 1], clamp);
            const done = p >= 1;
            return (
              <div key={label} style={{ marginTop: 22 }}>
                <div style={{ fontSize: 26, fontWeight: 700, color: K.muted, marginBottom: 8 }}>{label}</div>
                <div
                  style={{
                    height: 76,
                    borderRadius: 16,
                    border: `3px solid ${done ? K.green : p > 0 ? K.blue : K.line}`,
                    background: done ? '#F0FDF4' : '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    padding: '0 22px',
                    fontSize: 32,
                    fontWeight: 600,
                    justifyContent: 'space-between',
                  }}
                >
                  <span>{value.slice(0, Math.floor(p * value.length))}</span>
                  {done && <span style={{ color: K.green, fontWeight: 900, fontSize: 36 }}>✓</span>}
                </div>
              </div>
            );
          })}
        </div>
      </Window>
      <Cue name="whoosh" at={0} volume={0.3} />
      {fields.map((_, i) => (
        <Cue key={i} name="pop" at={6 + (i + 1) * per} volume={0.22} />
      ))}
    </Stage>
  );
};

// --- 7. A Gmail reply moves the tracker ----------------------------------------------------------------

const COLS = ['Applied', 'Interview', 'Offer'];

export const Tracker: React.FC<SceneProps> = ({ text, dur }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const mailAt = 4;
  const moveAt = Math.round(dur * 0.48);
  const mail = usePop(mailAt, 240);
  const move = spring({ frame: frame - moveAt, fps, config: { damping: 15, stiffness: 200 } });
  const colW = 300;
  const cardX = 90 + move * colW;
  const cardY = 860 - Math.sin(move * Math.PI) * 60;
  const status = move > 0.5 ? 'Interview' : 'Applied';
  return (
    <Stage tint={K.green}>
      <div
        style={{
          position: 'absolute',
          top: 240,
          left: 70,
          right: 130,
          background: '#fff',
          borderRadius: 26,
          padding: '24px 28px',
          display: 'flex',
          gap: 22,
          alignItems: 'center',
          boxShadow: '0 30px 70px rgba(0,0,0,0.5)',
          transform: `translateY(${(1 - mail) * -400}px)`,
        }}
      >
        <div style={{ width: 72, height: 72, borderRadius: 18, background: '#fff', boxShadow: `0 0 0 2px ${K.line}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 40, fontWeight: 900, color: '#EA4335' }}>M</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 26, fontWeight: 700, color: K.muted }}>Gmail · {text[0] ?? 'Nimbus Labs'}</div>
          <div style={{ fontSize: 33, fontWeight: 800, color: K.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{text[1] ?? 'Interview invite'}</div>
        </div>
      </div>
      <div style={{ position: 'absolute', top: 650, left: 70, right: 130, display: 'flex', gap: 20 }}>
        {COLS.map((c, i) => (
          <div key={c} style={{ width: colW - 20, height: 560, borderRadius: 26, background: i === 1 && move > 0.5 ? 'rgba(22,163,74,0.22)' : 'rgba(255,255,255,0.08)', border: '2px solid rgba(255,255,255,0.14)', padding: 20 }}>
            <div style={{ color: '#fff', fontSize: 32, fontWeight: 800 }}>{c}</div>
          </div>
        ))}
      </div>
      <div
        style={{
          position: 'absolute',
          left: cardX,
          top: cardY,
          width: colW - 60,
          background: '#fff',
          borderRadius: 20,
          padding: '22px 22px',
          boxShadow: '0 24px 50px rgba(0,0,0,0.45)',
          transform: `rotate(${Math.sin(move * Math.PI) * 4}deg)`,
        }}
      >
        <div style={{ fontSize: 27, fontWeight: 900, color: K.ink, lineHeight: 1.15 }}>Frontend Engineer</div>
        <div style={{ fontSize: 22, fontWeight: 600, color: K.muted, marginTop: 4 }}>Nimbus Labs</div>
        <div style={{ marginTop: 14, display: 'inline-block', padding: '6px 16px', borderRadius: 999, background: status === 'Interview' ? K.green : K.blue, color: '#fff', fontWeight: 800, fontSize: 22 }}>{status}</div>
      </div>
      <Cue name="pop" at={mailAt} volume={0.4} />
      <Cue name="ding" at={moveAt + 6} volume={0.5} />
    </Stage>
  );
};

// --- 8. Call to action ------------------------------------------------------------------------------------

export const Cta: React.FC<SceneProps> = ({ text }) => {
  const frame = useCurrentFrame();
  const logo = usePop(0, 320);
  const pill = usePop(8, 280);
  const bio = usePop(16, 260);
  const bounce = Math.abs(Math.sin((frame - 16) / 5)) * 26;
  return (
    <Stage>
      <div style={{ position: 'absolute', top: 470, width: '100%', textAlign: 'center', transform: `scale(${1.6 - 0.6 * logo})`, opacity: Math.min(1, logo * 2) }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 30 }}>
          <div style={{ width: 150, height: 150, borderRadius: 40, background: K.blue, color: '#fff', fontSize: 110, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 20px 60px rgba(59,91,255,0.6)' }}>R</div>
          <div style={{ fontSize: 150, fontWeight: 900, color: '#fff', letterSpacing: '-0.05em' }}>
            Role<span style={{ color: K.yellow }}>setu</span>
          </div>
        </div>
      </div>
      <div style={{ position: 'absolute', top: 760, width: '100%', display: 'flex', justifyContent: 'center', transform: `scale(${pill})` }}>
        <div style={{ background: '#fff', color: K.ink, fontSize: 66, fontWeight: 900, padding: '20px 50px', borderRadius: 999 }}>{text[0] ?? 'Free on Chrome'}</div>
      </div>
      <div style={{ position: 'absolute', top: 960, width: '100%', textAlign: 'center', color: K.yellow, opacity: bio, transform: `translateY(${bounce}px)` }}>
        <div style={{ fontSize: 60, fontWeight: 900 }}>{text[1] ?? 'link in bio'}</div>
        <div style={{ fontSize: 90, lineHeight: 1 }}>↓</div>
      </div>
      <Cue name="slam" at={0} volume={0.6} />
    </Stage>
  );
};

export const SCENES: Record<string, React.FC<SceneProps>> = {
  hook: Hook,
  blind: Blind,
  jobpage: JobPage,
  panel: Panel,
  resume: Resume,
  autofill: Autofill,
  tracker: Tracker,
  cta: Cta,
  stale: Stale,
  sources: Sources,
  fresh: Fresh,
  matches: Matches,
  apply: CompanyApply,
  stop: Stop,
  signup: Signup,
  retype: Retype,
  questions: Questions,
  knows: Knows,
  oneclick: OneClick,
  aiwrite: AiWrite,
  yousubmit: YouSubmit,
};
