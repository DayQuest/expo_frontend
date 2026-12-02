import { useEffect, useRef } from 'react';

import { VideoOverlay } from '@/constants/theme';
import { playbackJump } from '@/lib/edit';

import type { EditorVideoProps } from './editor-video-shared';

/** Edit-aware player on a plain <video> (browser). */
export function EditorVideo({
  uri,
  edit,
  playing,
  scrubbing = false,
  seek,
  onDuration,
  onTime,
  onPlayingChange,
}: EditorVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const latest = useRef({ edit, scrubbing, playing, onDuration, onTime, onPlayingChange });
  useEffect(() => {
    latest.current = { edit, scrubbing, playing, onDuration, onTime, onPlayingChange };
  });

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let probing = false;

    const report = () => {
      if (!Number.isFinite(video.duration) || video.duration <= 0) return false;
      latest.current.onDuration?.(video.duration);
      if (probing) {
        probing = false;
        video.currentTime = latest.current.edit?.segments[0]?.start ?? 0;
      }
      return true;
    };
    const onMeta = () => {
      // MediaRecorder webm has no duration header (Chrome says Infinity).
      // Seeking far past the end makes the browser work it out.
      if (!report()) {
        probing = true;
        video.currentTime = 1e101;
      }
    };
    const onDurationChange = () => {
      report();
    };
    const onPlay = () => latest.current.onPlayingChange?.(true);
    const onPause = () => latest.current.onPlayingChange?.(false);
    const onEnded = () => {
      video.currentTime = latest.current.edit?.segments[0]?.start ?? 0;
      if (latest.current.playing) video.play().catch(() => {});
    };

    video.addEventListener('loadedmetadata', onMeta);
    video.addEventListener('durationchange', onDurationChange);
    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('ended', onEnded);

    // timeupdate fires only ~4x a second: too coarse for tight cut points.
    let frame = 0;
    const tick = () => {
      if (!probing) {
        const { edit: e, scrubbing: s, onTime: report } = latest.current;
        report?.(video.currentTime);
        if (e && !s && !video.paused) {
          const jump = playbackJump(e, video.currentTime);
          if (jump != null) video.currentTime = jump;
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      video.removeEventListener('loadedmetadata', onMeta);
      video.removeEventListener('durationchange', onDurationChange);
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('ended', onEnded);
    };
  }, [uri]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (playing) {
      // Autoplay with sound can be refused until the user taps; report the truth.
      video.play().catch(() => latest.current.onPlayingChange?.(false));
    } else {
      video.pause();
    }
  }, [playing]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = Boolean(edit?.muted);
  }, [edit?.muted]);

  useEffect(() => {
    if (seek && videoRef.current) videoRef.current.currentTime = seek.t;
  }, [seek]);

  return <video ref={videoRef} src={uri} playsInline preload="auto" style={videoStyle} />;
}

const videoStyle: React.CSSProperties = {
  width: '100%',
  height: '100%',
  objectFit: 'cover',
  backgroundColor: VideoOverlay.background,
  pointerEvents: 'none',
};
