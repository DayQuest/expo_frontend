import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { LocalVideoPreview } from '@/components/video/local-preview';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { uploadVideo } from '@/lib/api/video-upload';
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
        <AppText variant="mediumHeader">{t('publish.missingVideo')}</AppText>
        <Button label={t('publish.goBack')} onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen scroll contentStyle={styles.screen}>
      <Button
        label={t('common.back')}
        variant="subtle"
        size="small"
        fullWidth={false}
        disabled={loading}
        onPress={() => router.back()}
      />

      <View style={[styles.preview, { backgroundColor: palette.scnd }]}>
        <LocalVideoPreview uri={uri} />
      </View>

      {(questTitle || questDescription) && (
        <View style={[styles.questCard, { backgroundColor: palette.prim }]}>
          <AppText variant="smallBody" tone="body">
            {t('publish.completing')}
          </AppText>
          <AppText variant="mediumHeader">{questTitle}</AppText>
          <AppText variant="normalBody" tone="body">
            {questDescription}
          </AppText>
          {__DEV__ && questUuid ? (
            <AppText variant="smallBody" tone="body">
              questUuid: {questUuid}
            </AppText>
          ) : null}
        </View>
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
            variant="outline"
            size="small"
            onPress={addHashtag}
          />
        ) : null}
        {hashtags.length > 0 ? (
          <View style={styles.tags}>
            {hashtags.map((tag) => (
              <Button
                key={tag}
                label={`#${tag}`}
                variant="subtle"
                size="small"
                fullWidth={false}
                onPress={() => setHashtags((prev) => prev.filter((item) => item !== tag))}
              />
            ))}
          </View>
        ) : null}

        {loading ? (
          <AppText variant="smallBody" tone="body">
            {t('publish.uploading', { percent: Math.round(progress * 100) })}
          </AppText>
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
    overflow: 'hidden',
  },
  questCard: {
    borderRadius: Radius.card,
    padding: Spacing.three,
    gap: Spacing.one,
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
