import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { VideoOverlay } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { useI18n } from '@/lib/i18n';
import { registerWebFile } from '@/lib/web-file-store';

import { RECORDER_ICON_SIZE, RecorderControls, RecorderMessage } from './recorder-controls';
import { MIN_RECORD_MS, type QuestRecorderProps } from './recorder-shared';
import { useRecordingClock } from './use-recording-clock';

type Facing = 'user' | 'environment';
type Status = 'starting' | 'ready' | 'denied' | 'error';

function canRecord(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  );
}

/** mp4 where the browser can (Safari, recent Chrome), otherwise webm. */
function pickMimeType(): string | undefined {
  const candidates = [
    'video/mp4;codecs=avc1,mp4a',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported?.(type));
}

/** In-app quest recorder for the browser: getUserMedia + MediaRecorder. */
export function QuestRecorder(props: QuestRecorderProps) {
  const { t } = useI18n();
  if (!canRecord()) {
    return (
      <RecorderMessage
        icon={<MaterialIcons name="videocam-off" size={RECORDER_ICON_SIZE} color={VideoOverlay.text} />}
        title={t('recorder.unsupported')}
        onClose={props.onClose}
      />
    );
  }
  return <WebRecorder {...props} />;
}

function WebRecorder({ questTitle, onClose, onRecorded }: QuestRecorderProps) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const discard = useRef(false);
  const onRecordedRef = useRef(onRecorded);

  const [facing, setFacing] = useState<Facing>('environment');
  const [status, setStatus] = useState<Status>('starting');
  const [canFlip, setCanFlip] = useState(false);
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clock = useRecordingClock(() => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') rec.stop();
  });
  const canPause = typeof MediaRecorder.prototype.pause === 'function';
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    onRecordedRef.current = onRecorded;
  }, [onRecorded]);

  // (Re)open the camera whenever the facing changes or the user retries.
  useEffect(() => {
    let cancelled = false;
    const open = async () => {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1080 },
            height: { ideal: 1920 },
          },
          audio: true,
        });
      } catch (err) {
        if (cancelled) return;
        const name = (err as { name?: string })?.name;
        setStatus(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'error');
        return;
      }
      if (cancelled) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        video.play().catch(() => {});
      }
      setStatus('ready');
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        if (!cancelled) setCanFlip(devices.filter((d) => d.kind === 'videoinput').length > 1);
      } catch {
        // Flip just stays hidden.
      }
    };
    open();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, [facing, attempt]);

  // Closing or navigating away mid-recording throws the take away.
  useEffect(() => {
    return () => {
      discard.current = true;
      const rec = recorderRef.current;
      if (rec && rec.state !== 'inactive') rec.stop();
    };
  }, []);

  const start = () => {
    const stream = streamRef.current;
    if (!stream || recording) return;
    setError(null);
    const mimeType = pickMimeType();
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    } catch {
      setError(t('recorder.failed'));
      return;
    }
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      const durationSec = clock.recordedMs() / 1000;
      clock.stop();
      setRecording(false);
      setPaused(false);
      if (discard.current || chunks.length === 0) return;
      const type = (rec.mimeType || mimeType || 'video/webm').split(';')[0];
      const ext = type.includes('mp4') ? 'mp4' : 'webm';
      const file = new File(chunks, `quest.${ext}`, { type });
      haptic('success');
      onRecordedRef.current({
        uri: registerWebFile(file),
        fileName: file.name,
        fileSize: file.size,
        durationSec,
      });
    };
    rec.onerror = () => {
      discard.current = true;
      clock.stop();
      setRecording(false);
      setPaused(false);
      setError(t('recorder.failed'));
    };
    discard.current = false;
    recorderRef.current = rec;
    rec.start(250);
    haptic('medium');
    clock.start();
    setPaused(false);
    setRecording(true);
  };

  const stop = () => {
    if (clock.recordedMs() < MIN_RECORD_MS) return;
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') rec.stop();
  };

  const togglePause = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    try {
      if (rec.state === 'recording') {
        rec.pause();
        clock.pause();
        setPaused(true);
      } else if (rec.state === 'paused') {
        rec.resume();
        clock.resume();
        setPaused(false);
      }
      haptic('selection');
    } catch {
      setError(t('recorder.pauseFailed'));
    }
  };

  const close = () => {
    discard.current = true;
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') rec.stop();
    onClose();
  };

  if (status === 'denied' || status === 'error') {
    return (
      <RecorderMessage
        icon={<MaterialIcons name="videocam-off" size={RECORDER_ICON_SIZE} color={VideoOverlay.text} />}
        title={status === 'denied' ? t('recorder.permissionTitle') : t('recorder.failed')}
        body={status === 'denied' ? t('recorder.deniedWeb') : undefined}
        action={{
          label: t('common.retry'),
          onPress: () => {
            setStatus('starting');
            setAttempt((n) => n + 1);
          },
        }}
        onClose={onClose}
      />
    );
  }

  return (
    <View style={styles.black}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{
          ...videoStyle,
          // Selfie preview reads like a mirror; the saved file is not mirrored.
          transform: facing === 'user' ? 'scaleX(-1)' : undefined,
        }}
      />
      <RecorderControls
        questTitle={questTitle}
        ready={status === 'ready'}
        recording={recording}
        paused={paused}
        elapsed={clock.elapsed}
        canFlip={canFlip}
        onFlip={() => {
          setStatus('starting');
          setFacing((f) => (f === 'user' ? 'environment' : 'user'));
        }}
        onToggle={recording ? stop : start}
        onPauseToggle={canPause ? togglePause : null}
        onClose={close}
        error={error}
      />
    </View>
  );
}

const videoStyle: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  objectFit: 'cover',
  backgroundColor: VideoOverlay.background,
};

const styles = StyleSheet.create({
  black: {
    flex: 1,
    backgroundColor: VideoOverlay.background,
  },
});
