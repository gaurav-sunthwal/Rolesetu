import React from 'react';
import { AbsoluteFill, OffthreadVideo, staticFile } from 'remotion';
import { K, usePop } from './kit';

export type ClipSpec = { path: string; start: number; end: number; audio: boolean; fill: boolean; focus?: number };

const FPS = 30;

/** Real footage as a scene: a person talking, or a screen recording. `title` is an
 * optional line of text over the top, the way creators label a clip. */
export const ClipScene: React.FC<{ clip: ClipSpec; title?: string }> = ({ clip, title }) => {
  const pop = usePop(2, 300);
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      {!clip.fill && (
        <OffthreadVideo
          src={staticFile(clip.path)}
          startFrom={Math.round(clip.start * FPS)}
          endAt={Math.round(clip.end * FPS)}
          muted
          style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(40px) brightness(0.5)', transform: 'scale(1.2)' }}
        />
      )}
      <AbsoluteFill>
        <OffthreadVideo
          src={staticFile(clip.path)}
          startFrom={Math.round(clip.start * FPS)}
          endAt={Math.round(clip.end * FPS)}
          muted={!clip.audio}
          style={{ width: '100%', height: '100%', objectFit: clip.fill ? 'cover' : 'contain', objectPosition: `${clip.focus ?? 50}% 50%` }}
        />
      </AbsoluteFill>
      {title && (
        <div style={{ position: 'absolute', top: 170, left: 70, right: 70, display: 'flex', justifyContent: 'center', transform: `scale(${pop})` }}>
          <div style={{ background: '#fff', color: K.ink, fontFamily: K.font, fontSize: 58, fontWeight: 900, lineHeight: 1.15, padding: '16px 34px', borderRadius: 22, textAlign: 'center', boxShadow: '0 16px 40px rgba(0,0,0,0.45)' }}>
            {title}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};
