'use client';

import { useId, useState, type ChangeEvent } from 'react';

import { Card, button, pill } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import {
  MAX_VIDEO_MB,
  PLATFORM_NAMES,
  TEXT_LIMITS,
  YOUTUBE_TITLE_LIMIT,
  captureThumbnail,
  uploadImage,
  uploadVideo,
  useSavePost,
} from '@/lib/social';
import type { SocialAccount, SocialPost } from '@/lib/types';

const field =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900';
const label = 'text-xs font-medium text-zinc-500';

type Video = { key: string; url: string | null; thumbnail: string | null };

/**
 * Writes a post or a reel, or edits one still in the queue. Saving never
 * publishes: a saved post waits as a draft until someone approves it there.
 */
export function PostComposer({
  accounts,
  editing,
  onDone,
}: {
  accounts: SocialAccount[];
  editing: SocialPost | null;
  onDone: () => void;
}) {
  const textId = useId();
  const imageLinkId = useId();
  const titleId = useId();
  const descriptionId = useId();
  const [text, setText] = useState(editing?.text ?? '');
  const [imageUrl, setImageUrl] = useState(editing?.image_url ?? '');
  const [video, setVideo] = useState<Video | null>(
    editing?.video_key
      ? { key: editing.video_key, url: editing.video_url, thumbnail: editing.thumbnail_url }
      : null,
  );
  const [media, setMedia] = useState<'image' | 'video'>(editing?.video_key ? 'video' : 'image');
  const [youtubeTitle, setYoutubeTitle] = useState(editing?.youtube_title ?? '');
  const [youtubeDescription, setYoutubeDescription] = useState(editing?.youtube_description ?? '');
  const [progress, setProgress] = useState<number | null>(null);
  const [chosen, setChosen] = useState<string[]>(
    editing?.targets.map((target) => target.account_id) ?? [],
  );
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const save = useSavePost();

  const active = accounts.filter((account) => account.status === 'active');
  const chosenAccounts = active.filter((account) => chosen.includes(account.id));
  const platforms = [...new Set(chosenAccounts.map((account) => account.platform))];
  const limit = platforms.length
    ? Math.min(...platforms.map((platform) => TEXT_LIMITS[platform]))
    : TEXT_LIMITS.linkedin;
  const tightest = platforms.find((platform) => TEXT_LIMITS[platform] === limit) ?? 'linkedin';
  const tooLong = text.trim().length > limit;
  const hasImage = media === 'image' && imageUrl.trim().length > 0;
  const hasVideo = media === 'video' && video !== null;
  const toYoutube = platforms.includes('youtube');
  const problem =
    platforms.includes('instagram') && !hasImage && !hasVideo
      ? 'Instagram needs an image or a reel.'
      : toYoutube && !hasVideo
        ? 'YouTube needs a reel. Upload one, or untick YouTube.'
        : toYoutube && !youtubeTitle.trim()
          ? 'Give the YouTube video a title.'
          : platforms.includes('linkedin') && hasVideo
            ? 'Reels cannot go to LinkedIn yet. Untick LinkedIn.'
            : null;
  const ready = text.trim().length > 0 && chosen.length > 0 && !tooLong && !problem;

  function toggle(id: string) {
    setChosen((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      setImageUrl(await uploadImage(file));
    } catch (error) {
      setUploadError(errorMessage(error));
    } finally {
      setUploading(false);
    }
  }

  async function onVideo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploadError(null);
    setProgress(0);
    try {
      const [stored, thumbnail] = await Promise.all([
        uploadVideo(file, setProgress),
        // A reel without a thumbnail still posts; the list shows a placeholder.
        captureThumbnail(file)
          .then(uploadImage)
          .catch(() => null),
      ]);
      setVideo({ key: stored.key, url: stored.url, thumbnail });
    } catch (error) {
      setUploadError(errorMessage(error));
    } finally {
      setProgress(null);
    }
  }

  function submit() {
    save.mutate(
      {
        id: editing?.id ?? null,
        body: {
          text: text.trim(),
          image_url: hasImage ? imageUrl.trim() : null,
          video_key: hasVideo ? video.key : null,
          youtube_title: toYoutube && youtubeTitle.trim() ? youtubeTitle.trim() : null,
          youtube_description: toYoutube ? youtubeDescription.trim() || null : null,
          thumbnail_url: hasVideo ? video.thumbnail : null,
          account_ids: chosen,
        },
      },
      {
        onSuccess: () => {
          setText('');
          setImageUrl('');
          setVideo(null);
          setYoutubeTitle('');
          setYoutubeDescription('');
          setChosen([]);
          onDone();
        },
      },
    );
  }

  const uploadingVideo = progress !== null;

  return (
    <Card>
      <div className="border-b border-zinc-200 px-4 py-3">
        <h2 className="font-semibold">{editing ? 'Edit post' : 'New post or reel'}</h2>
        <p className="text-sm text-zinc-500">
          Saved posts wait as drafts. Nothing goes out until you approve it in the queue.
        </p>
      </div>
      <form
        className="space-y-4 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) submit();
        }}
      >
        <div>
          <label htmlFor={textId} className={label}>
            {media === 'video' ? 'Caption' : 'Text'}
          </label>
          <textarea
            id={textId}
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={7}
            className={`${field} mt-1 leading-relaxed`}
            placeholder="What do you want to say? #hashtags work on every platform."
          />
          <p className={`mt-1 text-xs ${tooLong ? 'font-semibold text-red-700' : 'text-zinc-500'}`}>
            {text.trim().length.toLocaleString()} / {limit.toLocaleString()} characters
            {platforms.length > 0 && ` (${PLATFORM_NAMES[tightest]} limit)`}
          </p>
        </div>

        <div>
          <div className="flex items-center gap-2" role="group" aria-label="What the post shows">
            <button
              type="button"
              aria-pressed={media === 'image'}
              onClick={() => setMedia('image')}
              className={pill(media === 'image')}
            >
              Image
            </button>
            <button
              type="button"
              aria-pressed={media === 'video'}
              onClick={() => setMedia('video')}
              className={pill(media === 'video')}
            >
              Reel (video)
            </button>
          </div>
          {media === 'video' ? (
            <div className="mt-3">
              {video ? (
                <div className="flex items-start gap-3">
                  {video.url ? (
                    <video
                      src={video.url}
                      controls
                      preload="metadata"
                      className="h-48 w-28 rounded-lg bg-black object-cover ring-1 ring-zinc-200"
                    />
                  ) : (
                    <p className="text-sm text-zinc-500">Reel uploaded.</p>
                  )}
                  <button type="button" onClick={() => setVideo(null)} className={button}>
                    Remove reel
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <label className={`${button} inline-block cursor-pointer`}>
                    {uploadingVideo
                      ? `Uploading… ${Math.round((progress ?? 0) * 100)}%`
                      : 'Upload a reel (.mp4)'}
                    <input
                      type="file"
                      accept="video/mp4"
                      className="sr-only"
                      disabled={uploadingVideo}
                      onChange={onVideo}
                    />
                  </label>
                  {uploadingVideo && (
                    <div
                      className="h-1.5 w-64 overflow-hidden rounded-full bg-zinc-200"
                      role="progressbar"
                      aria-label="Upload progress"
                      aria-valuenow={Math.round((progress ?? 0) * 100)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="h-full bg-zinc-900 transition-[width]"
                        style={{ width: `${Math.round((progress ?? 0) * 100)}%` }}
                      />
                    </div>
                  )}
                  <p className="text-xs text-zinc-500">
                    Vertical 9:16 MP4, 3 to 90 seconds, up to {MAX_VIDEO_MB} MB.
                  </p>
                </div>
              )}
            </div>
          ) : imageUrl ? (
            <div className="mt-2 flex items-start gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- any host, shown as uploaded */}
              <img
                src={imageUrl}
                alt="The post's image"
                className="h-24 w-24 rounded-lg object-cover ring-1 ring-zinc-200"
              />
              <button type="button" onClick={() => setImageUrl('')} className={button}>
                Remove image
              </button>
            </div>
          ) : (
            <div className="mt-2 space-y-2">
              <label className={`${button} inline-block cursor-pointer`}>
                {uploading ? 'Uploading…' : 'Upload an image'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={uploading}
                  onChange={onFile}
                />
              </label>
              <div>
                <label htmlFor={imageLinkId} className="text-xs text-zinc-500">
                  or paste an https link to an image (a shared score card works too)
                </label>
                <input
                  id={imageLinkId}
                  type="url"
                  value={imageUrl}
                  onChange={(event) => setImageUrl(event.target.value)}
                  placeholder="https://…"
                  className={`${field} mt-1`}
                />
              </div>
            </div>
          )}
          {uploadError && (
            <p role="alert" className="mt-1 text-sm text-red-700">
              {uploadError}
            </p>
          )}
        </div>

        <fieldset>
          <legend className={label}>Post to</legend>
          {active.length === 0 ? (
            <p className="mt-1 text-sm text-zinc-500">Connect an account above first.</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {active.map((account) => (
                <label
                  key={account.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-sm ring-1 focus-within:outline-2 focus-within:outline-blue-500 ${chosen.includes(account.id) ? 'bg-zinc-900 text-white ring-zinc-900' : 'bg-white ring-zinc-200 hover:bg-zinc-50'}`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={chosen.includes(account.id)}
                    onChange={() => toggle(account.id)}
                  />
                  {account.name}
                  <span className="opacity-70">· {PLATFORM_NAMES[account.platform]}</span>
                </label>
              ))}
            </div>
          )}
        </fieldset>

        {toYoutube && (
          <div className="space-y-3 rounded-lg bg-zinc-50 p-3 ring-1 ring-zinc-200">
            <div>
              <label htmlFor={titleId} className={label}>
                YouTube title
              </label>
              <input
                id={titleId}
                value={youtubeTitle}
                maxLength={YOUTUBE_TITLE_LIMIT}
                onChange={(event) => setYoutubeTitle(event.target.value.replace(/[<>]/g, ''))}
                placeholder="POV: subah ka pehla email #shorts"
                className={`${field} mt-1`}
              />
              <p className="mt-1 text-xs text-zinc-500">
                {youtubeTitle.trim().length} / {YOUTUBE_TITLE_LIMIT} characters
              </p>
            </div>
            <div>
              <label htmlFor={descriptionId} className={label}>
                YouTube description (optional: the caption is used otherwise)
              </label>
              <textarea
                id={descriptionId}
                value={youtubeDescription}
                onChange={(event) => setYoutubeDescription(event.target.value)}
                rows={3}
                className={`${field} mt-1`}
              />
            </div>
          </div>
        )}

        {problem && chosen.length > 0 && (
          <p className="text-sm font-semibold text-amber-700">{problem}</p>
        )}

        {save.isError && (
          <p role="alert" className="text-sm text-red-700">
            {errorMessage(save.error)}
          </p>
        )}

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={!ready || save.isPending || uploading || uploadingVideo}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-50"
          >
            {save.isPending ? 'Saving…' : editing ? 'Save changes' : 'Save draft'}
          </button>
          {editing && (
            <button type="button" onClick={onDone} className={button}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </Card>
  );
}
