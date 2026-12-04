import React from 'react';
import { AbsoluteFill } from 'remotion';
import { parseStars } from './parts';
import { C, fontFamily } from './theme';

export type PostCardProps = { headline: string; subline: string };

/** The image on a LinkedIn post (1080×1350, the tallest LinkedIn shows uncropped). */
export const PostCard: React.FC<PostCardProps> = ({ headline, subline }) => (
  <AbsoluteFill
    style={{
      background: `radial-gradient(circle at 20% 15%, #3E45E0 0%, transparent 55%),
        radial-gradient(circle at 85% 90%, #B8358F 0%, transparent 50%),
        linear-gradient(165deg, #191C62 0%, #2A2398 55%, #1B1650 100%)`,
      fontFamily,
      color: C.white,
      padding: 100,
      justifyContent: 'space-between',
    }}
  >
    <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: '0.2em', opacity: 0.8 }}>ROLESETU</div>
    <div>
      <div style={{ fontSize: 104, fontWeight: 900, lineHeight: 1.05, letterSpacing: '-0.03em' }}>
        {parseStars(headline).map(({ word, hl }, i) => (
          <span key={i} style={{ color: hl ? C.yellow : undefined }}>
            {word}{' '}
          </span>
        ))}
      </div>
      <div style={{ marginTop: 44, fontSize: 46, fontWeight: 600, lineHeight: 1.3, opacity: 0.88 }}>{subline}</div>
    </div>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <div style={{ fontSize: 38, fontWeight: 800 }}>rolesetu.vercel.app</div>
      <div
        style={{
          padding: '14px 28px',
          borderRadius: 999,
          background: C.yellow,
          color: C.ink,
          fontSize: 32,
          fontWeight: 800,
        }}
      >
        Free Chrome extension
      </div>
    </div>
  </AbsoluteFill>
);
