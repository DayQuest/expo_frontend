import { MaterialIcons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { IconButton, Touchable } from '@/components/ui/touchable';
import { EDIT_ACCENT, EditTimeline } from '@/components/video/edit-timeline';
import { EditorVideo } from '@/components/video/editor-video';
import { formatClock } from '@/components/video/recorder-shared';
import { Radius, Spacing, VideoOverlay } from '@/constants/theme';
import {
  canEdit,
  editedTime,
  initialEdit,
  isEdited,
  keptLength,
  moveEdge,
  removeSegment,
  segmentIndexAt,
  serializeSegments,
  splitAt,
  type VideoEdit,
} from '@/lib/edit';
import { haptic } from '@/lib/haptics';
import { useI18n } from '@/lib/i18n';
import { firstParam } from '@/lib/route-params';
import { revokeWebFile } from '@/lib/web-file-store';

type EditParams = {
  uri?: string;
  fileName?: string;
  fileSize?: string;
  durationSec?: string;
  /** "record" when the clip only exists because it was just recorded. */
  source?: string;
  questUuid?: string;
  questTitle?: string;
  questDescription?: string;
  groupId?: string;
};

const MAX_UNDO = 30;

/** Cut step between capture and posting: trim, split, delete parts, mute. */
export default function EditScreen() {
  const { t } = useI18n();
  const params = useLocalSearchParams<EditParams>();
  const uri = firstParam(params.uri);
  const fromRecorder = firstParam(params.source) === 'record';

  const knownDuration = useMemo(() => {
    const n = Number(firstParam(params.durationSec));
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [params.durationSec]);

  const [duration, setDuration] = useState<number | null>(knownDuration);
  const [edit, setEdit] = useState<VideoEdit | null>(knownDuration ? initialEdit(knownDuration) : null);
  const [history, setHistory] = useState<VideoEdit[]>([]);
  const [selected, setSelected] = useState(0);
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [scrubbing, setScrubbing] = useState(false);
  const [seek, setSeek] = useState<{ t: number; n: number } | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const resumeAfterScrub = useRef(false);
  const editBeforeDrag = useRef<VideoEdit | null>(null);

  // This screen owns the clip for the whole capture flow (publish sits on top
  // of it), so the browser blob is released only when the flow is left.
  useEffect(() => {
    return () => {
      if (Platform.OS === 'web' && uri) revokeWebFile(uri);
    };
  }, [uri]);

  // Stop playback while publishing is on top; resume when coming back.
  useFocusEffect(
    useCallback(() => {
      setPlaying(true);
      return () => setPlaying(false);
    }, []),
  );

  const seekTo = (seconds: number) => {
    setPosition(seconds);
    setSeek((s) => ({ t: seconds, n: (s?.n ?? 0) + 1 }));
  };

  const onDuration = (d: number) => {
    setDuration(d);
    setEdit((cur) => {
      if (!cur) return initialEdit(d);
      // The player's number is the precise one: pull a slightly-too-long cut in.
      const segments = cur.segments
        .map((s) => ({ start: s.start, end: Math.min(s.end, d) }))
        .filter((s) => s.end - s.start > 0.1);
      return segments.length ? { ...cur, segments } : initialEdit(d);
    });
  };

  const commit = (next: VideoEdit) => {
    if (edit) setHistory((h) => [...h.slice(-(MAX_UNDO - 1)), edit]);
    setEdit(next);
  };

  if (!uri) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.topBar}>
          <IconButton icon="arrow-back" color={VideoOverlay.text} accessibilityLabel={t('common.back')} onPress={() => router.back()} />
        </View>
        <View style={styles.center}>
          <AppText variant="mediumHeader" style={styles.text}>
            {t('publish.missingVideo')}
          </AppText>
        </View>
      </SafeAreaView>
    );
  }

  const ready = edit && canEdit(duration);
  const segmentCount = edit?.segments.length ?? 1;

  const onSplit = () => {
    if (!edit) return;
    const next = splitAt(edit, position);
    if (!next) {
      haptic('warning');
      return;
    }
    haptic('medium');
    commit(next);
    // Select the new right-hand part: that's usually the one you want to cut next.
    setSelected(Math.max(0, segmentIndexAt(next, position + 0.01)));
  };

  const onDelete = () => {
    if (!edit) return;
    const next = removeSegment(edit, selected);
    if (!next) {
      haptic('warning');
      return;
    }
    haptic('medium');
    commit(next);
    const nextSel = Math.min(selected, next.segments.length - 1);
    setSelected(nextSel);
    seekTo(next.segments[nextSel].start);
  };

  const onMute = () => {
    if (!edit) return;
    haptic('selection');
    commit({ ...edit, muted: !edit.muted });
  };

  const onUndo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    haptic('selection');
    setHistory((h) => h.slice(0, -1));
    setEdit(prev);
    setSelected((s) => Math.min(s, prev.segments.length - 1));
  };

  const onReset = () => {
    if (!duration || !edit) return;
    haptic('selection');
    commit(initialEdit(duration));
    setSelected(0);
    seekTo(0);
  };

  const onNext = () => {
    if (!edit) return;
    setPlaying(false);
    const cut = isEdited(edit, duration);
    router.push({
      pathname: '/camera-publish',
      params: {
        uri,
        fileName: firstParam(params.fileName),
        fileSize: firstParam(params.fileSize),
        durationSec: duration ? duration.toFixed(2) : '',
        segments: cut ? serializeSegments(edit.segments) : '',
        muted: edit.muted ? '1' : '',
        questUuid: firstParam(params.questUuid),
        questTitle: firstParam(params.questTitle),
        questDescription: firstParam(params.questDescription),
        groupId: firstParam(params.groupId),
      },
    });
  };

  const onBack = () => {
    // A fresh recording exists nowhere else: leaving throws it away.
    if (fromRecorder) setConfirmDiscard(true);
    else router.back();
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar style="light" />

      <View style={styles.topBar}>
        <IconButton
          icon="arrow-back"
          color={VideoOverlay.text}
          accessibilityLabel={t('common.back')}
          onPress={onBack}
        />
        <AppText variant="mediumHeader" style={styles.text}>
          {t('edit.title')}
        </AppText>
        <Button
          label={t('edit.next')}
          size="small"
          fullWidth={false}
          disabled={!edit}
          onPress={onNext}
        />
      </View>

      <View style={styles.stage}>
        <Touchable
          accessibilityLabel={playing ? t('trim.pausePreview') : t('trim.playPreview')}
          feedback="none"
          hitSlop={0}
          onPress={() => setPlaying((p) => !p)}
          style={styles.preview}>
          <EditorVideo
            uri={uri}
            edit={edit}
            playing={playing}
            scrubbing={scrubbing}
            seek={seek}
            onDuration={onDuration}
            onTime={setPosition}
            onPlayingChange={(p) => {
              if (!scrubbing) setPlaying(p);
            }}
          />
          {!playing && !scrubbing ? (
            <View style={styles.playOverlay} pointerEvents="none">
              <View style={styles.playBadge}>
                <MaterialIcons name="play-arrow" size={40} color={VideoOverlay.text} />
              </View>
            </View>
          ) : null}
          {edit?.muted ? (
            <View style={styles.mutedBadge} pointerEvents="none">
              <MaterialIcons name="volume-off" size={16} color={VideoOverlay.text} />
            </View>
          ) : null}
        </Touchable>
      </View>

      <View style={styles.panel}>
        <View style={styles.clockRow}>
          <AppText variant="smallBody" style={[styles.text, styles.mono]}>
            {edit
              ? `${formatClock(editedTime(edit, position))} / ${formatClock(keptLength(edit))}`
              : '–:–– / –:––'}
          </AppText>
          {segmentCount > 1 ? (
            <AppText variant="smallBody" style={styles.muted}>
              {t('edit.parts', { count: segmentCount })}
            </AppText>
          ) : null}
        </View>

        {ready ? (
          <EditTimeline
            duration={duration}
            edit={edit}
            selected={Math.min(selected, edit.segments.length - 1)}
            position={position}
            onSelect={setSelected}
            onSeek={seekTo}
            onEdgeMove={(i, edge, seconds) => {
              const next = moveEdge(edit, i, edge, seconds, duration);
              setEdit(next);
              seekTo(next.segments[i][edge]);
            }}
            onScrubStart={(kind) => {
              resumeAfterScrub.current = playing || kind !== 'seek';
              setPlaying(false);
              setScrubbing(true);
              if (kind !== 'seek') editBeforeDrag.current = edit;
            }}
            onScrubEnd={(kind) => {
              setScrubbing(false);
              const before = editBeforeDrag.current;
              editBeforeDrag.current = null;
              if (kind !== 'seek' && before) {
                setHistory((h) => [...h.slice(-(MAX_UNDO - 1)), before]);
                // Show the result: play the part you just trimmed from its start.
                const part = edit.segments[Math.min(selected, edit.segments.length - 1)];
                if (part) seekTo(part.start);
              }
              setPlaying(resumeAfterScrub.current);
            }}
          />
        ) : (
          <View style={styles.timelinePlaceholder} />
        )}

        <View style={styles.tools}>
          <Tool icon="content-cut" label={t('edit.split')} onPress={onSplit} disabled={!ready} />
          <Tool
            icon="delete-outline"
            label={t('edit.delete')}
            onPress={onDelete}
            disabled={!ready || segmentCount < 2}
          />
          <Tool
            icon={edit?.muted ? 'volume-off' : 'volume-up'}
            label={edit?.muted ? t('edit.soundOff') : t('edit.soundOn')}
            onPress={onMute}
            disabled={!edit}
            active={edit?.muted}
          />
          <Tool icon="undo" label={t('edit.undo')} onPress={onUndo} disabled={history.length === 0} />
          <Tool
            icon="restart-alt"
            label={t('edit.reset')}
            onPress={onReset}
            disabled={!ready || !isEdited(edit, duration)}
          />
        </View>

        <AppText variant="smallBody" style={[styles.muted, styles.hint]}>
          {segmentCount > 1 ? t('edit.hintParts') : t('edit.hint')}
        </AppText>
      </View>

      <Sheet
        visible={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        placement="center"
        title={t('edit.discardTitle')}
        description={t('edit.discardBody')}>
        <Button
          label={t('edit.discard')}
          variant="danger"
          onPress={() => {
            setConfirmDiscard(false);
            router.back();
          }}
        />
        <Button
          label={t('common.cancel')}
          variant="subtle"
          size="medium"
          onPress={() => setConfirmDiscard(false)}
        />
      </Sheet>
    </SafeAreaView>
  );
}

function Tool({
  icon,
  label,
  onPress,
  disabled,
  active,
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <Touchable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled), selected: Boolean(active) }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.tool, disabled && styles.toolDisabled]}>
      <View style={[styles.toolIcon, active && styles.toolIconActive]}>
        <MaterialIcons name={icon} size={22} color={active ? '#000' : VideoOverlay.text} />
      </View>
      <AppText variant="smallBody" numberOfLines={1} style={styles.toolLabel}>
        {label}
      </AppText>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: VideoOverlay.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    gap: Spacing.two,
  },
  text: {
    color: VideoOverlay.text,
  },
  muted: {
    color: VideoOverlay.textMuted,
  },
  mono: {
    fontVariant: ['tabular-nums'],
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.two,
  },
  preview: {
    height: '100%',
    maxWidth: '100%',
    aspectRatio: 9 / 16,
    borderRadius: Radius.card,
    overflow: 'hidden',
    backgroundColor: '#111',
  },
  playOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBadge: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: VideoOverlay.scrim,
  },
  mutedBadge: {
    position: 'absolute',
    top: Spacing.two,
    right: Spacing.two,
    padding: Spacing.one,
    borderRadius: Radius.pill,
    backgroundColor: VideoOverlay.scrim,
  },
  panel: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.three,
    gap: Spacing.three,
  },
  clockRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timelinePlaceholder: {
    height: 56,
    borderRadius: Radius.small,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  tools: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  tool: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.one,
  },
  toolDisabled: {
    opacity: 0.35,
  },
  toolIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  toolIconActive: {
    backgroundColor: EDIT_ACCENT,
  },
  toolLabel: {
    color: VideoOverlay.text,
    fontSize: 12,
  },
  hint: {
    textAlign: 'center',
  },
});
