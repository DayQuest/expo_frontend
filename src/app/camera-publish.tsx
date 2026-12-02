import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { MaterialIcons } from '@expo/vector-icons';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { EmptyState } from '@/components/ui/state-view';
import { TextField } from '@/components/ui/text-field';
import { Touchable } from '@/components/ui/touchable';
import { LocalVideoPreview } from '@/components/video/local-preview';
import { IconSize, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { uploadVideo } from '@/lib/api/video-upload';
import { haptic } from '@/lib/haptics';
import { useI18n } from '@/lib/i18n';
import { firstParam } from '@/lib/route-params';
import { revokeWebFile } from '@/lib/web-file-store';

type PublishParams = {
  uri?: string;
  fileName?: string;
  fileSize?: string;
  questUuid?: string;
  questTitle?: string;
  questDescription?: string;
};

export default function CameraPublishScreen() {
  const { palette } = useTheme();
  const { t } = useI18n();
  const params = useLocalSearchParams<PublishParams>();
  const uri = firstParam(params.uri);
  const fileName = firstParam(params.fileName) || 'quest.mp4';
  const questUuid = firstParam(params.questUuid);
  const questTitle = firstParam(params.questTitle);
  const questDescription = firstParam(params.questDescription);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [hashtagInput, setHashtagInput] = useState('');
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [descriptionError, setDescriptionError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const fileSize = useMemo(() => {
    const n = Number(firstParam(params.fileSize));
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [params.fileSize]);

  useEffect(() => {
    return () => {
      if (Platform.OS === 'web' && uri) {
        revokeWebFile(uri);
      }
    };
  }, [uri]);

  const addHashtag = () => {
    const tag = hashtagInput.trim().toLowerCase().replace(/^#/, '');
    if (!tag || hashtags.includes(tag)) return;
    setHashtags((prev) => [...prev, tag]);
    setHashtagInput('');
  };

  const onPublish = async () => {
    setError(null);
    setSuccess(false);
    let invalid = false;
    if (!title.trim()) {
      setTitleError(t('publish.titleRequired'));
      invalid = true;
    } else setTitleError(null);
    if (!description.trim()) {
      setDescriptionError(t('publish.descriptionRequired'));
      invalid = true;
    } else setDescriptionError(null);
    if (!questUuid || questUuid === 'NONE') {
      setError(t('publish.blockedQuestId'));
      invalid = true;
    }
    if (invalid || !uri) return;

    setLoading(true);
    setProgress(0);
    try {
      const result = await uploadVideo(uri, title, description, {
        fileName,
        fileSize,
        hashtags,
        questUuid,
        questTitle,
        onProgress: setProgress,
      });

      if (result.status === 'completed') {
        if (Platform.OS === 'web') revokeWebFile(uri);
        haptic('success');
        setSuccess(true);
        setTimeout(() => {
          // Replace onto quest tab so focus refresh can reload completion state
          router.replace('/(tabs)');
        }, 1200);
      } else {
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

  return (
    <Screen scroll contentStyle={styles.screen}>
      {/* Leaving mid-upload would orphan it, so back is a no-op while uploading. */}
      <ScreenHeader onBack={() => !loading && router.back()} />

      <View style={[styles.preview, { backgroundColor: palette.scnd, borderColor: palette.border }]}>
        <LocalVideoPreview uri={uri} />
      </View>

      {(questTitle || questDescription) && (
        <Card padding={Spacing.three}>
          <View style={styles.eyebrow}>
            <MaterialIcons name="flag" size={IconSize.sm} color={palette.body} />
            <AppText variant="smallBody" tone="body">
              {t('publish.completing')}
            </AppText>
          </View>
          <AppText variant="mediumHeader">{questTitle}</AppText>
          {questDescription ? (
            <AppText variant="normalBody" tone="body" numberOfLines={3}>
              {questDescription}
            </AppText>
          ) : null}
        </Card>
      )}

      {!questUuid || questUuid === 'NONE' ? (
        <AppText variant="smallBody" tone="danger">
          {t('publish.blockedQuestId')}
        </AppText>
      ) : null}

      <View style={styles.form}>
        <TextField
          label={t('publish.titleLabel')}
          value={title}
          onChangeText={setTitle}
          error={titleError}
          editable={!loading}
        />
        <TextField
          label={t('publish.descriptionLabel')}
          value={description}
          onChangeText={setDescription}
          error={descriptionError}
          editable={!loading}
          multiline
          style={styles.multiline}
        />
        <TextField
          label={t('publish.hashtagLabel')}
          value={hashtagInput}
          onChangeText={setHashtagInput}
          editable={!loading}
          onSubmitEditing={addHashtag}
          placeholder={t('publish.hashtagPlaceholder')}
        />
        {hashtagInput.trim() ? (
          <Button
            label={t('publish.addHashtag')}
            icon="add"
            variant="outline"
            size="small"
            onPress={addHashtag}
          />
        ) : null}
        {hashtags.length > 0 ? (
          <View style={styles.tags}>
            {hashtags.map((tag) => (
              <Touchable
                key={tag}
                accessibilityLabel={`${t('common.remove')} #${tag}`}
                disabled={loading}
                onPress={() => setHashtags((prev) => prev.filter((item) => item !== tag))}
                style={[styles.chip, { backgroundColor: palette.scnd, borderColor: palette.border }]}>
                <AppText variant="normalBody">#{tag}</AppText>
                <MaterialIcons name="close" size={IconSize.sm} color={palette.body} />
              </Touchable>
            ))}
          </View>
        ) : null}

        {loading ? (
          <View style={styles.progressWrap}>
            <View
              style={[styles.progressTrack, { backgroundColor: palette.scnd }]}
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
              <View
                style={[
                  styles.progressFill,
                  { backgroundColor: palette.primaryButton, width: `${Math.round(progress * 100)}%` },
                ]}
              />
            </View>
            <AppText variant="smallBody" tone="body">
              {t('publish.uploading', { percent: Math.round(progress * 100) })}
            </AppText>
          </View>
        ) : null}
        {error ? (
          <AppText variant="smallBody" tone="danger">
            {error}
          </AppText>
        ) : null}
        {success ? (
          <AppText variant="smallBody" tone="success">
            {t('publish.uploaded')}
          </AppText>
        ) : null}

        <Button
          label={t('publish.publishButton')}
          loading={loading}
          disabled={!questUuid || questUuid === 'NONE'}
          onPress={onPublish}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  preview: {
    height: 280,
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  eyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    minHeight: 36,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.two,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  progressWrap: {
    gap: Spacing.one,
  },
  progressTrack: {
    height: 6,
    borderRadius: Radius.pill,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Radius.pill,
  },
  form: {
    gap: Spacing.three,
  },
  multiline: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
});
