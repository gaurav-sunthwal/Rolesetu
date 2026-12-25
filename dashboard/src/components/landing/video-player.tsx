'use client';

import { Play, Volume2 } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { trackStart } from '@/features/start-page/track';

const PLAYER_ORIGIN = 'https://www.youtube-nocookie.com';

/**
 * A YouTube video that costs nothing until it is played: a still picture and a
 * play button first, and the player (and YouTube's scripts) only after a click.
 *
 * With `autoPlay` it starts on arrival instead, muted because browsers leave a
 * video with sound paused until a tap. The first tap on the page starts it over
 * with sound. People who ask for reduced motion still get the still picture.
 */
export function VideoPlayer({
  videoId,
  title,
  autoPlay = false,
  className,
}: {
  videoId: string;
  title: string;
  autoPlay?: boolean;
  className?: string;
}) {
  const [playing, setPlaying] = useState<'no' | 'loading' | 'muted' | 'sound'>('no');
  const player = useRef<HTMLIFrameElement>(null);
  // Muted at first when it started by itself, and never reloaded after that.
  const [startedMuted, setStartedMuted] = useState(false);

  useEffect(() => {
    if (!autoPlay || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // After the page is readable, so YouTube's scripts never hold it up.
    const timer = window.setTimeout(() => {
      setStartedMuted(true);
      setPlaying('loading');
    }, 0);
    return () => window.clearTimeout(timer);
  }, [autoPlay]);

  // Unmutes the player already there: loading a new one takes seconds longer.
  function playWithSound() {
    const command = (func: string, args: unknown[] = []) =>
      player.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        PLAYER_ORIGIN,
      );
    command('unMute');
    command('setVolume', [100]);
    command('seekTo', [0, true]);
    command('playVideo');
    setPlaying('sound');
  }

  // The first tap anywhere brings the sound, but not one on a link or button, which
  // is meant for something else, nor one made after scrolling past the video.
  const onPageTap = useEffectEvent((event: MouseEvent) => {
    const box = player.current?.getBoundingClientRect();
    const inView = box && box.bottom > 0 && box.top < window.innerHeight;
    const onControl =
      event.target instanceof Element &&
      event.target.closest('a, button, input, textarea, select, label, summary, [role="dialog"]');
    if (!inView || onControl) return;
    // The button is counted by its data-track; this tap was not on it.
    trackStart('play_sound');
    playWithSound();
  });

  useEffect(() => {
    if (playing !== 'muted') return;
    // Not `click`: iPhones send none for a tap on plain text. A scroll sends no pointerup.
    const listener = (event: PointerEvent) => onPageTap(event);
    document.addEventListener('pointerup', listener);
    return () => document.removeEventListener('pointerup', listener);
  }, [playing]);

  return (
    <div className={className}>
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl border bg-black shadow-2xl shadow-black/20">
        {playing !== 'no' ? (
          <iframe
            ref={player}
            // The sound button waits for this: a player still loading ignores commands.
            onLoad={() => setPlaying((now) => (now === 'loading' ? 'muted' : now))}
            src={`${PLAYER_ORIGIN}/embed/${videoId}?autoplay=1&rel=0&playsinline=1${startedMuted ? '&mute=1&enablejsapi=1' : ''}`}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            className="absolute inset-0 size-full"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying('sound')}
            data-track="play_video"
            className="group focus-visible:ring-ring/60 absolute inset-0 size-full outline-none focus-visible:ring-4"
          >
            <Image
              src={`https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`}
              alt=""
              fill
              priority={autoPlay}
              sizes="(min-width: 1024px) 640px, 100vw"
              className="object-cover transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transition-none"
            />
            <span aria-hidden className="absolute inset-0 bg-black/20" />
            <span className="bg-primary text-primary-foreground absolute top-1/2 left-1/2 flex size-16 -translate-1/2 items-center justify-center rounded-full shadow-xl transition-transform group-hover:scale-110 motion-reduce:transition-none sm:size-20">
              <Play className="ml-1 size-7 fill-current" />
            </span>
            <span className="sr-only">Play video: {title}</span>
          </button>
        )}
        {playing === 'muted' ? (
          <button
            type="button"
            onClick={playWithSound}
            data-track="play_sound"
            className="group focus-visible:ring-ring/60 absolute inset-0 flex size-full items-center justify-center outline-none focus-visible:ring-4 focus-visible:ring-inset"
          >
            <span className="bg-primary text-primary-foreground group-hover:bg-primary/90 inline-flex h-14 items-center gap-2.5 rounded-full px-6 text-base font-medium shadow-xl">
              <Volume2 aria-hidden className="size-5" />
              Play with sound
            </span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
