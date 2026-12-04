import React from 'react';
import { Easing, interpolate, useCurrentFrame } from 'remotion';
import { Cue, Cursor, K, Slam, Stage, clamp, usePop, usePunch, useShake } from './kit';
import type { SceneProps } from './scenes';

// --- Stop: the cursor is already on Apply at frame 0, and STOP lands on the first word --------

export const Stop: React.FC<SceneProps> = ({ text }) => {
  const frame = useCurrentFrame();
  const slamAt = 3;
  const stamp = usePop(slamAt, 420);
  const shake = useShake(slamAt, 30, 12);
  const lineAt = 15;
  const cx = interpolate(frame, [0, slamAt], [720, 620], { ...clamp, easing: Easing.out(Easing.cubic) });
  const freeze = interpolate(frame, [slamAt, slamAt + 6], [1, 0.45], clamp);
  return (
    <Stage tint={K.red}>
      <div style={{ position: 'absolute', inset: 0, transform: shake }}>
        <div style={{ position: 'absolute', top: 1060, left: 0, right: 0, display: 'flex', justifyContent: 'center', opacity: freeze }}>
          <div style={{ background: K.blue, color: '#fff', fontSize: 92, fontWeight: 900, padding: '44px 140px', borderRadius: 36, boxShadow: '0 30px 80px rgba(59,91,255,0.55)' }}>
            {text[0] ?? 'Apply'}
          </div>
        </div>
        <Cursor x={cx} y={1150} />
        <div
          style={{
            position: 'absolute',
            top: 330,
            left: 0,
            right: 0,
            display: 'flex',
            justifyContent: 'center',
            transform: `scale(${2.6 - 1.6 * stamp}) rotate(-6deg)`,
            opacity: interpolate(stamp, [0, 0.15], [0, 1], clamp),
          }}
        >
          <div style={{ background: K.red, color: '#fff', fontSize: 250, fontWeight: 900, letterSpacing: '-0.04em', padding: '6px 70px', borderRadius: 40, border: '12px solid #fff', boxShadow: '0 30px 90px rgba(239,68,68,0.6)' }}>
            {text[1] ?? 'STOP'}
          </div>
        </div>
        {frame >= lineAt && <Slam words={text[2] ?? "Don't hit Apply yet."} size={96} top={720} delay={lineAt} color={K.yellow} />}
      </div>
      <Cue name="slam" at={slamAt} volume={0.9} />
    </Stage>
  );
};

// --- Signup: the account is one click away -----------------------------------------------------

export const Signup: React.FC<SceneProps> = ({ text, dur }) => {
  const frame = useCurrentFrame();
  const card = usePop(0, 260);
  const clickAt = Math.min(18, Math.round(dur * 0.3));
  const done = usePop(clickAt + 3, 340);
  const pill = usePop(clickAt + 10, 280);
  const bio = usePop(clickAt + 16, 260);
  const punch = usePunch([clickAt + 3]);
  const cx = interpolate(frame, [2, clickAt - 2], [880, 560], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const cy = interpolate(frame, [2, clickAt - 2], [1100, 770], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const press = interpolate(frame, [clickAt - 3, clickAt, clickAt + 3], [0, 1, 0], clamp);
  const bounce = Math.abs(Math.sin((frame - clickAt - 16) / 5)) * 24;
  const clicked = frame >= clickAt + 3;
  return (
    <Stage>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${punch})` }}>
        <div style={{ position: 'absolute', top: 250, width: '100%', textAlign: 'center' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 22 }}>
            <div style={{ width: 100, height: 100, borderRadius: 28, background: K.blue, color: '#fff', fontSize: 72, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 16px 44px rgba(59,91,255,0.6)' }}>R</div>
            <div style={{ fontSize: 100, fontWeight: 900, color: '#fff', letterSpacing: '-0.05em' }}>
              Role<span style={{ color: K.yellow }}>setu</span>
            </div>
          </div>
        </div>
        <div
          style={{
            position: 'absolute',
            top: 470,
            left: 90,
            right: 90,
            background: '#fff',
            borderRadius: 40,
            padding: '56px 56px 60px',
            textAlign: 'center',
            boxShadow: '0 40px 90px rgba(0,0,0,0.55)',
            transform: `translateY(${(1 - card) * 400}px) scale(${0.9 + 0.1 * card})`,
            opacity: card,
          }}
        >
          <div style={{ fontSize: 62, fontWeight: 900, color: K.ink, letterSpacing: '-0.03em' }}>{text[0] ?? 'Make your free account'}</div>
          <div
            style={{
              marginTop: 44,
              height: 130,
              borderRadius: 26,
              border: `3px solid ${clicked ? K.green : K.line}`,
              background: clicked ? K.greenBg : '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 22,
              fontSize: 44,
              fontWeight: 800,
              color: clicked ? K.green : K.ink,
            }}
          >
            {clicked ? (
              <span style={{ transform: `scale(${done})`, display: 'inline-block' }}>✓ You're in</span>
            ) : (
              <>
                <span style={{ fontSize: 56, fontWeight: 900, color: K.blue }}>G</span>
                {text[1] ?? 'Continue with Google'}
              </>
            )}
          </div>
        </div>
        <div style={{ position: 'absolute', top: 1010, width: '100%', display: 'flex', justifyContent: 'center', transform: `scale(${pill})` }}>
          <div style={{ background: K.yellow, color: K.ink, fontSize: 58, fontWeight: 900, padding: '18px 46px', borderRadius: 999 }}>{text[2] ?? 'Free · no time limit'}</div>
        </div>
        <div style={{ position: 'absolute', top: 1150, width: '100%', textAlign: 'center', color: '#fff', opacity: bio, transform: `translateY(${bounce}px)` }}>
          <div style={{ fontSize: 58, fontWeight: 900 }}>{text[3] ?? 'link in bio'}</div>
          <div style={{ fontSize: 86, lineHeight: 1 }}>↓</div>
        </div>
        {!clicked && <Cursor x={cx} y={cy} press={press} />}
      </div>
      <Cue name="whoosh" at={0} volume={0.3} />
      <Cue name="ding" at={clickAt + 3} volume={0.7} />
    </Stage>
  );
};

// --- Step badge: "1/3" keeps people watching to the last one ------------------------------------

export const StepBadge: React.FC<{ label: string }> = ({ label }) => {
  const pop = usePop(0, 360);
  return (
    <div style={{ position: 'absolute', top: 120, width: '100%', display: 'flex', justifyContent: 'center', zIndex: 40, fontFamily: K.font }}>
      <div
        style={{
          background: K.yellow,
          color: K.ink,
          fontSize: 54,
          fontWeight: 900,
          padding: '12px 40px',
          borderRadius: 999,
          letterSpacing: '-0.02em',
          transform: `scale(${pop})`,
          boxShadow: '0 14px 40px rgba(255,210,31,0.35)',
        }}
      >
        {label}
      </div>
    </div>
  );
};
