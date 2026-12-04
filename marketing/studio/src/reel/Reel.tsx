import React from 'react';
import { AbsoluteFill, Audio, CalculateMetadataFunction, Series, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { getAudioDurationInSeconds } from '@remotion/media-utils';
import { Word } from '../parts';
import { Captions } from '../Short';
import { K, SfxContext, Sfx } from './kit';
import { SCENES } from './scenes';
import { StepBadge } from './scenes-signup';
import { ClipScene, ClipSpec } from './scenes-clip';

const FPS = 30;
// Tight gaps: a pause longer than this reads as a stall on a phone.
const GAP_SECONDS = 0.08;
const END_HOLD = 0.5;
// Demo scenes need time for their animation even when the line is short.
const MIN_SECONDS: Record<string, number> = {
  jobpage: 2.6,
  panel: 2.4,
  resume: 2.8,
  autofill: 2.2,
  tracker: 2.4,
  stale: 2.4,
  sources: 2.2,
  fresh: 2.4,
  matches: 3.0,
  apply: 2.4,
  signup: 2.0,
  blind: 2.3,
  retype: 2.4,
  questions: 3.2,
  knows: 2.2,
  oneclick: 2.6,
  aiwrite: 3.4,
  yousubmit: 3.0,
};
const DEFAULT_MIN = 1.5;

export type ReelLine = { scene: string; text: string[]; audio: string | null; words: Word[]; trim?: number; speech?: number; badge?: string | null; clip?: ClipSpec | null };
export type ReelProps = { lines: ReelLine[]; music: string | null; musicStart?: number; musicVolume?: number; sfx: Sfx; frames?: number[] };

export const fitReel: CalculateMetadataFunction<ReelProps> = async ({ props }) => {
  const frames = await Promise.all(
    props.lines.map(async (line, i) => {
      const seconds = line.speech ?? (line.audio ? await getAudioDurationInSeconds(staticFile(line.audio)) : 2.4);
      // A clip plays for exactly its own length: cutting on the speaker's last word.
      if (line.clip) return Math.round(seconds * FPS);
      const hold = i === props.lines.length - 1 ? END_HOLD : GAP_SECONDS;
      return Math.ceil(Math.max(seconds + hold, MIN_SECONDS[line.scene] ?? DEFAULT_MIN) * FPS);
    }),
  );
  return { durationInFrames: frames.reduce((a, b) => a + b, 0), props: { ...props, frames } };
};

const Progress: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return <div style={{ position: 'absolute', top: 0, left: 0, height: 9, width: `${(frame / durationInFrames) * 100}%`, background: K.yellow, zIndex: 50 }} />;
};

/** True while a clip with its own speech is playing, so the music steps back. */
const talkingAt = (lines: ReelLine[], frames: number[] | undefined, frame: number): boolean => {
  let at = 0;
  for (let i = 0; i < lines.length; i++) {
    const len = frames?.[i] ?? 72;
    if (frame < at + len) return Boolean(lines[i].clip?.audio);
    at += len;
  }
  return false;
};

export const Reel: React.FC<ReelProps> = ({ lines, music, musicStart = 0, musicVolume = 0.16, sfx, frames }) => (
  <SfxContext.Provider value={sfx}>
    <AbsoluteFill style={{ background: K.bg }}>
      <Series>
        {lines.map((line, i) => {
          const Scene = SCENES[line.scene];
          const dur = frames?.[i] ?? 72;
          return (
            <Series.Sequence key={i} durationInFrames={dur}>
              {line.clip ? <ClipScene clip={line.clip} title={line.text[0]} /> : Scene ? <Scene text={line.text} dur={dur} /> : null}
              {line.audio && <Audio src={staticFile(line.audio)} startFrom={Math.round((line.trim ?? 0) * FPS)} />}
              {line.badge && <StepBadge label={line.badge} />}
              <Captions words={line.words} />
            </Series.Sequence>
          );
        })}
      </Series>
      {music && <Audio src={staticFile(music)} startFrom={Math.round(musicStart * FPS)} volume={(f) => (talkingAt(lines, frames, f) ? musicVolume * 0.2 : musicVolume)} />}
      <Progress />
    </AbsoluteFill>
  </SfxContext.Provider>
);
