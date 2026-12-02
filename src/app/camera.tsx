import { MaterialIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { IconButton } from '@/components/ui/touchable';
import { IconSize, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/lib/i18n';
import { getImagePicker } from '@/lib/native/image-picker';
import { firstParam } from '@/lib/route-params';
import { registerWebFile } from '@/lib/web-file-store';

type QuestParams = {
  questUuid?: string;
  questTitle?: string;
  questDescription?: string;
};

type PickerAsset = {
  uri: string;
  fileName?: string | null;
  fileSize?: number | null;
};

function goToPublish(
  asset: PickerAsset,
  quest: { questUuid: string; questTitle: string; questDescription: string },
) {
  if (!quest.questUuid || quest.questUuid === 'NONE') {
    return false;
  }
  router.push({
    pathname: '/camera-publish',
    params: {
      uri: asset.uri,
      fileName: asset.fileName ?? 'quest.mp4',
      fileSize: String(asset.fileSize ?? ''),
      questUuid: quest.questUuid,
      questTitle: quest.questTitle,
      questDescription: quest.questDescription,
    },
  });
  return true;
}

export default function CameraScreen() {
  const { palette } = useTheme();
  const { t } = useI18n();
  const raw = useLocalSearchParams<QuestParams>();
  const quest = useMemo(
    () => ({
      questUuid: firstParam(raw.questUuid),
      questTitle: firstParam(raw.questTitle),
      questDescription: firstParam(raw.questDescription),
    }),
    [raw.questUuid, raw.questTitle, raw.questDescription],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isWeb = Platform.OS === 'web';
  const ImagePicker = isWeb ? null : getImagePicker();
  const hasQuest = Boolean(quest.questUuid && quest.questUuid !== 'NONE');

  const pickFromWebFile = () => {
    setError(null);
    if (!hasQuest) {
      setError(t('camera.missingQuestId'));
      return;
    }
    if (typeof document === 'undefined') {
      setError(t('camera.filePickerUnavailable'));
      return;
    }

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'video/mp4,video/quicktime,video/x-m4v,video/webm,.mp4,.mov,.m4v,.avi';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const uri = registerWebFile(file);
      if (!goToPublish({ uri, fileName: file.name, fileSize: file.size }, quest)) {
        setError(t('camera.missingQuestId'));
      }
    };
    input.click();
  };

  const pickFromLibrary = async () => {
    setError(null);
    if (!ImagePicker) {
      setError(t('camera.needsDevClient'));
      return;
    }
    if (!hasQuest) {
      setError(t('camera.missingQuestId'));
      return;
    }

    setBusy(true);
    try {
      const current = await ImagePicker.getMediaLibraryPermissionsAsync();
      if (!current.granted) {
        const requested = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!requested.granted) {
          setError(t('camera.photoPermissionRequired'));
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        quality: 1,
        videoMaxDuration: 90,
      });
      if (!result.canceled && result.assets[0]) {
        if (!goToPublish(result.assets[0], quest)) {
          setError(t('camera.missingQuestId'));
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const recordVideo = async () => {
    setError(null);
    if (!ImagePicker) {
      setError(t('camera.needsDevClient'));
      return;
    }
    if (!hasQuest) {
      setError(t('camera.missingQuestId'));
      return;
    }

    setBusy(true);
    try {
      const current = await ImagePicker.getCameraPermissionsAsync();
      if (!current.granted) {
        const requested = await ImagePicker.requestCameraPermissionsAsync();
        if (!requested.granted) {
          setError(t('camera.cameraPermissionRequired'));
          return;
        }
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['videos'],
        quality: 1,
        videoMaxDuration: 90,
        cameraType: ImagePicker.CameraType.back,
      });
      if (!result.canceled && result.assets[0]) {
        if (!goToPublish(result.assets[0], quest)) {
          setError(t('camera.missingQuestId'));
        }
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen contentStyle={styles.screen}>
      {/* Presented as a full-screen modal, so it closes (X) rather than going back. */}
      <View style={styles.closeRow}>
        <IconButton
          icon="close"
          accessibilityLabel={t('common.close')}
          onPress={() => router.back()}
          style={styles.close}
        />
      </View>

      <ScreenHeader
        onBack={null}
        title={t('camera.title')}
        subtitle={t(isWeb ? 'camera.subtitleWeb' : 'camera.subtitle')}
      />

      {(quest.questTitle || quest.questDescription) && (
        <Card>
          <View style={styles.eyebrow}>
            <MaterialIcons name="flag" size={IconSize.sm} color={palette.body} />
            <AppText variant="smallBody" tone="body">
              {t('quest.tabYourQuest')}
            </AppText>
          </View>
          <AppText variant="mediumHeader">{quest.questTitle}</AppText>
          <AppText variant="normalBody" tone="body">
            {quest.questDescription}
          </AppText>
        </Card>
      )}

      {!hasQuest ? (
        <AppText variant="smallBody" tone="danger">
          {t('camera.missingQuestId')}
        </AppText>
      ) : null}

      {!isWeb && !ImagePicker ? (
        <AppText variant="smallBody" tone="danger">
          {t('camera.missingNativeModules')}
        </AppText>
      ) : null}

      <View style={styles.actions}>
        {isWeb ? (
          <Button
            label={t('camera.chooseVideoFile')}
            icon="upload-file"
            disabled={!hasQuest}
            onPress={pickFromWebFile}
          />
        ) : (
          <>
            <Button
              label={t('camera.recordVideo')}
              icon="videocam"
              loading={busy}
              disabled={!ImagePicker || !hasQuest}
              onPress={recordVideo}
            />
            <Button
              label={t('camera.chooseFromGallery')}
              variant="outline"
              icon="photo-library"
              disabled={busy || !ImagePicker || !hasQuest}
              onPress={pickFromLibrary}
            />
          </>
        )}
      </View>

      {error ? (
        <AppText variant="smallBody" tone="danger">
          {error}
        </AppText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: Spacing.three,
    paddingTop: Spacing.three,
  },
  closeRow: {
    alignItems: 'flex-end',
  },
  close: {
    marginRight: -Spacing.two,
  },
  eyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  actions: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    gap: Spacing.three,
    paddingBottom: Spacing.four,
  },
});
