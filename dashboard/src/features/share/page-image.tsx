import { ImageResponse } from 'next/og';

import { CARD_SIZE, Frame, INK, MUTED } from '@/features/share/card-image';
import { SITE } from '@/lib/site';

// The brand blue, as on the share card's "Worth a shot".
const ACCENT = '#2f5bea';

export const PAGE_IMAGE = { size: CARD_SIZE, contentType: 'image/png' } as const;

const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

/**
 * The preview picture for a public page (jobs, skills, companies, blog), in the
 * same frame as a shared match score. With no title it is the site's own card.
 */
export function renderPageImage(card: {
  eyebrow?: string;
  title?: string;
  detail?: string;
  chips?: string[];
}): ImageResponse {
  const title = clip(card.title ?? SITE.tagline, 90);
  return new ImageResponse(
    <Frame>
      <div style={{ display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'center' }}>
        {card.eyebrow ? (
          <div style={{ display: 'flex', fontSize: 30, fontWeight: 700, color: ACCENT }}>
            {clip(card.eyebrow, 60)}
          </div>
        ) : null}
        <div
          style={{
            display: 'flex',
            marginTop: 8,
            fontSize: title.length > 50 ? 56 : 72,
            fontWeight: 700,
            color: INK,
            lineHeight: 1.1,
          }}
        >
          {title}
        </div>
        {card.detail ? (
          <div style={{ display: 'flex', marginTop: 20, fontSize: 32, color: MUTED }}>
            {clip(card.detail, 80)}
          </div>
        ) : null}
        {card.chips?.length ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 32 }}>
            {card.chips.slice(0, 6).map((chip) => (
              <div
                key={chip}
                style={{
                  display: 'flex',
                  padding: '8px 20px',
                  borderRadius: 999,
                  background: '#e8eefc',
                  color: INK,
                  fontSize: 26,
                  fontWeight: 600,
                }}
              >
                {clip(chip, 30)}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </Frame>,
    CARD_SIZE,
  );
}
