import React from 'react';
import {
  AbsoluteFill,
  Audio,
  CalculateMetadataFunction,
  Series,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { getAudioDurationInSeconds } from '@remotion/media-utils';
import { Background, Headline, Item, Word } from './parts';
import { C, fontFamily } from './theme';
import { ChecklistVisual, FormVisual, ScoreVisual, StatVisual, TrackerVisual } from './visuals';

export const FPS = 30;
// A short breath after each line before the next scene starts.
const PAUSE_SECONDS = 0.3;
const FALLBACK_SECONDS = 3;

export type Visual = 'headline' | 'score' | 'checklist' | 'form' | 'tracker' | 'stat';

export type Segment = {
  kind: 'hook' | 'beat' | 'cta';
  onScreen: string;
  audio: string | null;
  words: Word[];
  visual?: Visual;
  items?: Item[];
  number?: number | null;
};

export type ShortProps = { segments: Segment[]; frames?: number[] };

export const fitToVoice: CalculateMetadataFunction<ShortProps> = async ({ props }) => {
  const frames = await Promise.all(
    props.segments.map(async (segment) => {
      let seconds = FALLBACK_SECONDS;
      if (segment.audio) {
        seconds = await getAudioDurationInSeconds(staticFile(segment.audio));
      } else if (segment.words.length) {
        seconds = segment.words[segment.words.length - 1].end;
      }
      const hold = segment.kind === 'cta' ? 1.2 : PAUSE_SECONDS;
      return Math.ceil((seconds + hold) * FPS);
    }),
  );
  return {
    durationInFrames: frames.reduce((a, b) => a + b, 0),
    props: { ...props, frames },
  };
};

/** Word-by-word captions: most people watch with the sound off. */
export const Captions: React.FC<{ words: Word[] }> = ({ words }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  // The word being spoken, or the last one spoken; hidden once the line has ended.
  let current = -1;
  words.forEach((w, i) => {
    if (w.start <= t) current = i;
  });
  if (current === -1 || t > words[words.length - 1].end + 0.6) return null;
  const groupStart = Math.floor(current / 4) * 4;
  const group = words.slice(groupStart, groupStart + 4);
  return (
    <div
      style={{
        position: 'absolute',
        bottom: 420,
        left: 70,
        right: 130,
        textAlign: 'center',
        fontFamily,
        fontWeight: 900,
        fontSize: 58,
        lineHeight: 1.2,
        textTransform: 'uppercase',
      }}
    >
      {group.map((w, i) => {
        const active = groupStart + i === current;
        return (
          <span
            key={i}
            style={{
              display: 'inline-block',
              margin: '0 10px',
              padding: '2px 10px',
              borderRadius: 12,
              color: active ? C.ink : C.white,
              background: active ? C.yellow : 'transparent',
              transform: `scale(${active ? 1.08 : 1})`,
              textShadow: active ? 'none' : '0 4px 18px rgba(0,0,0,0.6)',
              // An outline keeps white words readable on bright footage.
              WebkitTextStroke: active ? undefined : '10px #000',
              paintOrder: 'stroke fill',
            }}
          >
            {w.text}
          </span>
        );
      })}
    </div>
  );
};

const Brandmark: React.FC = () => (
  <div
    style={{
      position: 'absolute',
      top: 110,
      width: '100%',
      textAlign: 'center',
      fontFamily,
      fontWeight: 800,
      fontSize: 34,
      letterSpacing: '0.2em',
      color: 'rgba(255,255,255,0.75)',
    }}
  >
    ROLESETU
  </div>
);

const BeatScene: React.FC<{ segment: Segment }> = ({ segment }) => {
  const items = segment.items ?? [];
  const number = segment.number ?? 0;
  if (segment.visual === 'headline' || !segment.visual) {
    return <Headline text={segment.onScreen} size={96} top={620} />;
  }
  return (
    <>
      <Headline text={segment.onScreen} size={66} top={230} />
      {segment.visual === 'score' && <ScoreVisual number={number} items={items} />}
      {segment.visual === 'checklist' && <ChecklistVisual items={items} />}
      {segment.visual === 'form' && <FormVisual items={items} />}
      {segment.visual === 'tracker' && <TrackerVisual items={items} />}
      {segment.visual === 'stat' && <StatVisual number={number} />}
    </>
  );
};

const CtaScene: React.FC<{ segment: Segment }> = ({ segment }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame, fps, config: { damping: 12 } });
  return (
    <AbsoluteFill style={{ fontFamily, color: C.white, alignItems: 'center' }}>
      <div
        style={{
          position: 'absolute',
          top: 560,
          fontSize: 150,
          fontWeight: 900,
          letterSpacing: '-0.05em',
          opacity: s,
          transform: `scale(${0.8 + 0.2 * s})`,
        }}
      >
        Role<span style={{ color: C.yellow }}>setu</span>
      </div>
      <Headline text={segment.onScreen} size={64} top={780} delay={8} />
      <div
        style={{
          position: 'absolute',
          top: 990,
          padding: '20px 40px',
          borderRadius: 999,
          background: C.white,
          color: C.primary,
          fontSize: 44,
          fontWeight: 800,
          opacity: interpolate(frame, [18, 30], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
        }}
      >
        rolesetu.vercel.app
      </div>
    </AbsoluteFill>
  );
};

const Scene: React.FC<{ segment: Segment }> = ({ segment }) => (
  <AbsoluteFill>
    {segment.kind !== 'cta' && <Brandmark />}
    {segment.kind === 'hook' && <Headline text={segment.onScreen} size={104} top={560} />}
    {segment.kind === 'beat' && <BeatScene segment={segment} />}
    {segment.kind === 'cta' && <CtaScene segment={segment} />}
    {segment.audio && <Audio src={staticFile(segment.audio)} />}
    <Captions words={segment.words} />
  </AbsoluteFill>
);

const Progress: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return (
    <div style={{ position: 'absolute', top: 0, left: 0, height: 10, width: `${(frame / durationInFrames) * 100}%`, background: C.yellow }} />
  );
};

export const Short: React.FC<ShortProps> = ({ segments, frames }) => (
  <AbsoluteFill>
    <Background />
    <Series>
      {segments.map((segment, i) => (
        <Series.Sequence key={i} durationInFrames={frames?.[i] ?? FALLBACK_SECONDS * FPS}>
          <Scene segment={segment} />
        </Series.Sequence>
      ))}
    </Series>
    <Progress />
  </AbsoluteFill>
);
