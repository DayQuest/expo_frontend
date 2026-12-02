import { MaterialIcons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { VideoOverlay } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { useI18n } from '@/lib/i18n';
import { getCamera, type CameraMod } from '@/lib/native/camera';

import { RECORDER_ICON_SIZE, RecorderControls, RecorderMessage } from './recorder-controls';
import {
  fileNameFromUri,
  MAX_RECORD_SECONDS,
  MIN_RECORD_MS,
  type QuestRecorderProps,
} from './recorder-shared';
import { useRecordingClock } from './use-recording-clock';

/** In-app quest recorder (iOS / Android) on expo-camera. */
export function QuestRecorder(props: QuestRecorderProps) {
  const { t } = useI18n();
  const Camera = getCamera();
  if (!Camera) {
    return (
      <RecorderMessage
        title={t('camera.missingNativeModules')}
        onClose={props.onClose}
        icon={<MaterialIcons name="videocam-off" size={RECORDER_ICON_SIZE} color={VideoOverlay.text} />}
      />
    );
  }
  return <NativeRecorder Camera={Camera} {...props} />;
}

type CameraViewInstance = InstanceType<CameraMod['CameraView']>;

function NativeRecorder({
  Camera,
  questTitle,
  onClose,
  onRecorded,
}: QuestRecorderProps & { Camera: CameraMod }) {
  const { CameraView, useCameraPermissions, useMicrophonePermissions } = Camera;
  const { t } = useI18n();
  const [camPerm, requestCam] = useCameraPermissions();
  const [micPerm, requestMic] = useMicrophonePermissions();

  const cameraRef = useRef<CameraViewInstance>(null);
  // Set when the user closes mid-recording: the file that comes back is thrown away.
  const discard = useRef(false);

  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [torch, setTorch] = useState(false);
  const [ready, setReady] = useState(false);
  // Pause needs Android or iOS 18+; the button only shows where it works.
  const [canPause, setCanPause] = useState(false);
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clock = useRecordingClock(() => cameraRef.current?.stopRecording());

  const requestAccess = async () => {
    const cam = await requestCam();
    if (cam.granted) await requestMic();
  };

  const onCameraReady = () => {
    setReady(true);
    try {
      setCanPause(Boolean(cameraRef.current?.getSupportedFeatures().toggleRecordingAsyncAvailable));
    } catch {
      setCanPause(false);
    }
  };

  const start = async () => {
    const camera = cameraRef.current;
    if (!camera || !ready || recording) return;
    haptic('medium');
    setError(null);
    discard.current = false;
    setPaused(false);
    setRecording(true);
    clock.start();
    try {
      // With pause, our clock enforces the limit on footage time; the native
      // maxDuration might count paused time too and cut the take short.
      const result = await camera.recordAsync(canPause ? {} : { maxDuration: MAX_RECORD_SECONDS });
      if (result?.uri && !discard.current) {
        haptic('success');
        onRecorded({
          uri: result.uri,
          fileName: fileNameFromUri(result.uri),
          fileSize: null,
          durationSec: clock.recordedMs() / 1000,
        });
      }
    } catch {
      if (!discard.current) setError(t('recorder.failed'));
    } finally {
      clock.stop();
      setRecording(false);
      setPaused(false);
      setTorch(false);
    }
  };

  const stop = () => {
    if (clock.recordedMs() < MIN_RECORD_MS) return;
    haptic('light');
    cameraRef.current?.stopRecording();
  };

  const togglePause = async () => {
    const camera = cameraRef.current;
    if (!camera || !recording) return;
    try {
      await camera.toggleRecordingAsync();
    } catch {
      setError(t('recorder.pauseFailed'));
      return;
    }
    haptic('selection');
    if (paused) clock.resume();
    else clock.pause();
    setPaused((p) => !p);
  };

  const close = () => {
    if (recording) {
      discard.current = true;
      cameraRef.current?.stopRecording();
    }
    onClose();
  };

  if (!camPerm) return <View style={styles.black} />;

  if (!camPerm.granted) {
    const blocked = !camPerm.canAskAgain;
    return (
      <RecorderMessage
        icon={<MaterialIcons name="videocam" size={RECORDER_ICON_SIZE} color={VideoOverlay.text} />}
        title={t('recorder.permissionTitle')}
        body={t('recorder.permissionBody')}
        action={
          blocked
            ? { label: t('recorder.openSettings'), onPress: () => Linking.openSettings() }
            : { label: t('recorder.grantAccess'), onPress: requestAccess }
        }
        onClose={onClose}
      />
    );
  }

  return (
    <View style={styles.black}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        mode="video"
        facing={facing}
        enableTorch={torch && facing === 'back'}
        mute={!micPerm?.granted}
        videoQuality="1080p"
        onCameraReady={onCameraReady}
        onMountError={() => setError(t('recorder.failed'))}
      />
      <RecorderControls
        questTitle={questTitle}
        ready={ready}
        recording={recording}
        paused={paused}
        elapsed={clock.elapsed}
        canFlip
        onFlip={() => {
          haptic('selection');
          setFacing((f) => (f === 'back' ? 'front' : 'back'));
        }}
        onToggle={recording ? stop : start}
        onPauseToggle={canPause ? togglePause : null}
        onClose={close}
        torch={facing === 'back' ? { on: torch, onToggle: () => setTorch((v) => !v) } : null}
        error={error}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  black: {
    flex: 1,
    backgroundColor: VideoOverlay.background,
  },
});
