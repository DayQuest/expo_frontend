import { MaterialIcons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { EmptyState } from '@/components/ui/state-view';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toast';
import { EditorVideo } from '@/components/video/editor-video';
import { formatClock } from '@/components/video/recorder-shared';
import { IconSize, Radius, Spacing, VideoOverlay } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { uploadVideo } from '@/lib/api/video-upload';
import { keptLength, parseSegments, type VideoEdit } from '@/lib/edit';
import { haptic } from '@/lib/haptics';
import { extractHashtags, MAX_HASHTAGS } from '@/lib/hashtags';
import { useI18n } from '@/lib/i18n';
import { firstParam } from '@/lib/route-params';

// Match the video-service limits so the server never has to reject text.
const MAX_TITLE = 100;
const MAX_DESCRIPTION = 1000;

type PublishParams = {
  uri?: string;
  fileName?: string;
  fileSize?: string;
  durationSec?: string;
  /** From the editor: "0.000-2.500,4.000-9.000", empty when uncut. */
  segments?: string;
  muted?: string;
  questUuid?: string;
  questTitle?: string;
  questDescription?: string;
  /** Friend group to post into; the video stays inside the group. */
  groupId?: string;
};

export default function CameraPublishScreen() {
  const { palette } = useTheme();
  const { t } = useI18n();
  const toast = useToast();
  const params = useLocalSearchParams<PublishParams>();
  const uri = firstParam(params.uri);
  const fileName = firstParam(params.fileName) || 'quest.mp4';
  const questUuid = firstParam(params.questUuid);
  const questTitle = firstParam(params.questTitle);
  const hasQuest = Boolean(questUuid && questUuid !== 'NONE');
  const groupId = firstParam(params.groupId);

  const fileSize = useMemo(() => {
    const n = Number(firstParam(params.fileSize));
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [params.fileSize]);

  const duration = useMemo(() => {
    const n = Number(firstParam(params.durationSec));
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [params.durationSec]);

  // The cut made in the editor; null = post the clip as it is.
  const edit = useMemo<VideoEdit | null>(() => {
    const segments = parseSegments(firstParam(params.segments));
    const muted = firstParam(params.muted) === '1';
    if (!segments && !muted) return null;
    return { segments: segments ?? [], muted };
  }, [params.segments, params.muted]);

  // Preview loops the cut (or the whole clip) silently, so typing isn't drowned out.
  const previewEdit = useMemo<VideoEdit>(() => {
    if (edit?.segments.length) return { ...edit, muted: true };
    return { segments: duration ? [{ start: 0, end: duration }] : [], muted: true };
  }, [edit, duration]);
  const length = previewEdit?.segments.length ? keptLength(previewEdit) : duration;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(true);

  useFocusEffect(
    useCallback(() => {
      setPreviewPlaying(true);
      return () => setPreviewPlaying(false);
    }, []),
  );

  const hashtags = useMemo(() => extractHashtags(description), [description]);
  const tooManyTags = useMemo(
    () => extractHashtags(description, MAX_HASHTAGS + 1).length > MAX_HASHTAGS,
    [description],
  );

  const onPublish = async () => {
    setError(null);
    if (!title.trim()) {
      setTitleError(t('publish.titleRequired'));
      haptic('error');
      return;
    }
    if (!hasQuest) {
      setError(t('publish.blockedQuestId'));
      return;
    }
    if (!uri) return;

    setLoading(true);
    setProgress(0);
    setPreviewPlaying(false);
    try {
      const result = await uploadVideo(uri, title, description, {
        fileName,
        fileSize,
        hashtags,
        questUuid,
        questTitle,
        groupId: groupId || null,
        edit,
        onProgress: setProgress,
      });

      if (result.status === 'completed') {
        haptic('success');
        toast.success(t(groupId ? 'groups.publishedToGroup' : 'publish.published'));
        // Replace onto the quest tab (or back onto the group) so its focus
        // refresh picks up completion; the editor releases the clip on unmount.
        if (groupId) {
          router.replace({ pathname: '/group/[id]', params: { id: groupId } });
        } else {
          router.replace('/(tabs)');
        }
      } else {
        haptic('error');
        setError(result.errorMessage ?? t('publish.uploadFailed'));
      }
    } finally {
      setLoading(false);
    }
  };

  if (!uri) {
    return (
      <Screen contentStyle={styles.screen}>
        <ScreenHeader />
        <EmptyState
          icon="videocam-off"
          title={t('publish.missingVideo')}
          action={{ label: t('publish.goBack'), onPress: () => router.back() }}
        />
      </Screen>
    );
  }

  const percent = Math.round(progress * 100);
  const facts = [
    length ? t('trim.length', { time: formatClock(length) }) : null,
    edit && edit.segments.length > 1 ? t('edit.parts', { count: edit.segments.length }) : null,
    edit?.muted ? t('edit.soundOff') : null,
  ].filter(Boolean);

  return (
    <Screen scroll contentStyle={styles.screen}>
      {/* Leaving mid-upload would orphan it, so back is a no-op while uploading. */}
      <ScreenHeader title={t('publish.title')} onBack={() => !loading && router.back()} />

      <View style={[styles.summary, { backgroundColor: palette.prim, borderColor: palette.border }]}>
        <View style={styles.thumb}>
          <EditorVideo uri={uri} edit={previewEdit} playing={previewPlaying} />
        </View>
        <View style={styles.summaryText}>
          {questTitle ? (
            <View style={styles.questRow}>
              <MaterialIcons name="flag" size={IconSize.sm} color={palette.body} />
              <AppText variant="smallBody" tone="body" numberOfLines={2} style={styles.flexShrink}>
                {questTitle}
              </AppText>
            </View>
          ) : null}
          {facts.length ? (
            <AppText variant="normalBody" style={styles.mono}>
              {facts.join(' · ')}
            </AppText>
          ) : null}
          <Button
            label={t('publish.editAgain')}
            icon="content-cut"
            variant="outline"
            size="small"
            fullWidth={false}
            disabled={loading}
            onPress={() => router.back()}
          />
        </View>
      </View>

      {!hasQuest ? (
        <AppText variant="smallBody" tone="danger">
          {t('publish.blockedQuestId')}
        </AppText>
      ) : null}

      <View style={styles.form}>
        <View>
          <TextField
            label={t('publish.titleLabel')}
            placeholder={t('publish.titlePlaceholder')}
            value={title}
            onChangeText={(v) => {
              setTitle(v);
              if (titleError && v.trim()) setTitleError(null);
            }}
            maxLength={MAX_TITLE}
            error={titleError}
            editable={!loading}
            returnKeyType="next"
          />
          <Counter value={title.length} max={MAX_TITLE} />
        </View>

        <View>
          <TextField
            label={t('publish.descriptionLabel')}
            placeholder={t('publish.descriptionPlaceholder')}
            value={description}
            onChangeText={setDescription}
            maxLength={MAX_DESCRIPTION}
            editable={!loading}
            multiline
            style={styles.multiline}
          />
          <Counter value={description.length} max={MAX_DESCRIPTION} />
        </View>

        {hashtags.length > 0 ? (
          <View style={styles.tags} accessibilityLabel={hashtags.map((h) => `#${h}`).join(', ')}>
            {hashtags.map((tag) => (
              <View key={tag} style={[styles.chip, { backgroundColor: palette.scnd }]}>
                <AppText variant="smallBody">#{tag}</AppText>
              </View>
            ))}
          </View>
        ) : null}
        {tooManyTags ? (
          <AppText variant="smallBody" tone="body">
            {t('publish.tooManyTags', { max: MAX_HASHTAGS })}
          </AppText>
        ) : null}
      </View>

      <View style={styles.footer}>
        {error ? (
          <AppText variant="smallBody" tone="danger">
            {error}
          </AppText>
        ) : null}
        <Button
          label={loading ? t('publish.uploading', { percent }) : t('publish.publishButton')}
          icon={loading ? undefined : 'send'}
          loading={loading && percent === 0}
          disabled={!hasQuest || loading}
          onPress={onPublish}
        />
        {loading ? (
          <View
            style={[styles.progressTrack, { backgroundColor: palette.scnd }]}
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: percent }}>
            <View
              style={[styles.progressFill, { backgroundColor: palette.primaryButton, width: `${percent}%` }]}
            />
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

/** "12/100" under a field; turns red at the limit. */
function Counter({ value, max }: { value: number; max: number }) {
  return (
    <AppText variant="smallBody" tone={value >= max ? 'danger' : 'body'} style={styles.counter}>
      {value}/{max}
    </AppText>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: Spacing.four,
    paddingBottom: Spacing.six,
  },
  summary: {
    flexDirection: 'row',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
  },
  thumb: {
    width: 96,
    aspectRatio: 9 / 16,
    borderRadius: Radius.field,
    overflow: 'hidden',
    backgroundColor: VideoOverlay.background,
  },
  summaryText: {
    flex: 1,
    gap: Spacing.two,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  questRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  flexShrink: {
    flexShrink: 1,
  },
  mono: {
    fontVariant: ['tabular-nums'],
  },
  form: {
    gap: Spacing.three,
  },
  multiline: {
    minHeight: 110,
    textAlignVertical: 'top',
  },
  counter: {
    alignSelf: 'flex-end',
    marginTop: Spacing.half,
    fontVariant: ['tabular-nums'],
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    marginTop: -Spacing.two,
  },
  chip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderRadius: Radius.pill,
  },
  footer: {
    gap: Spacing.two,
  },
  progressTrack: {
    height: 4,
    borderRadius: Radius.pill,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Radius.pill,
  },
});
