import React from 'react';
import { Composition, Still } from 'remotion';
import { PostCard, PostCardProps } from './PostCard';
import { FPS, Short, ShortProps, fitToVoice } from './Short';
import { Reel, ReelProps, fitReel } from './reel/Reel';

// What the studio shows when opened by hand. Real runs pass their own props.
const SAMPLE: ShortProps = {
  segments: [
    { kind: 'hook', onScreen: '50 applications. *Zero* replies?', audio: null, words: [] },
    {
      kind: 'beat',
      onScreen: 'See your fit *before* you apply',
      audio: null,
      words: [],
      visual: 'score',
      number: 72,
      items: [
        { label: 'React', state: 'strong' },
        { label: 'Node.js', state: 'partial' },
        { label: 'AWS', state: 'missing' },
      ],
    },
    { kind: 'cta', onScreen: 'Free Chrome extension', audio: null, words: [] },
  ],
};

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="Short"
      component={Short}
      width={1080}
      height={1920}
      fps={FPS}
      durationInFrames={FPS * 10}
      defaultProps={SAMPLE}
      calculateMetadata={fitToVoice}
    />
    <Composition
      id="Reel"
      component={Reel}
      width={1080}
      height={1920}
      fps={FPS}
      durationInFrames={FPS * 20}
      defaultProps={{ lines: [{ scene: 'hook', text: [], audio: null, words: [] }], music: null, sfx: null } satisfies ReelProps}
      calculateMetadata={fitReel}
    />
    <Still
      id="Card"
      component={PostCard}
      width={1080}
      height={1350}
      defaultProps={{ headline: 'Stop applying *blind*', subline: 'See your fit before you apply.' } satisfies PostCardProps}
    />
  </>
);
