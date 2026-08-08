import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Palette, Radius, Spacing } from '@/constants/theme';
import { getImagePicker } from '@/lib/native/image-picker';
import { firstParam } from '@/lib/route-params';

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
  const ImagePicker = getImagePicker();
  const hasQuest = Boolean(quest.questUuid && quest.questUuid !== 'NONE');

  const pickFromLibrary = async () => {
    setError(null);
    if (!ImagePicker) {
      setError('Camera/gallery needs a rebuilt Dev Client (expo-image-picker).');
      return;
    }
    if (!hasQuest) {
      setError('Missing quest id — go back and start the quest again.');
      return;
    }

    setBusy(true);
    try {
      const current = await ImagePicker.getMediaLibraryPermissionsAsync();
      if (!current.granted) {
        const requested = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!requested.granted) {
          setError('Photo library permission is required.');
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
          setError('Missing quest id — go back and start the quest again.');
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const recordVideo = async () => {
    setError(null);
    if (!ImagePicker) {
      setError('Camera/gallery needs a rebuilt Dev Client (expo-image-picker).');
      return;
    }
    if (!hasQuest) {
      setError('Missing quest id — go back and start the quest again.');
      return;
    }

    setBusy(true);
    try {
      const current = await ImagePicker.getCameraPermissionsAsync();
      if (!current.granted) {
        const requested = await ImagePicker.requestCameraPermissionsAsync();
        if (!requested.granted) {
          setError('Camera permission is required.');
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
          setError('Missing quest id — go back and start the quest again.');
        }
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen contentStyle={styles.screen}>
      <Button
        label="Close"
        variant="subtle"
        size="small"
        fullWidth={false}
        onPress={() => router.back()}
      />

      <View style={styles.hero}>
        <AppText variant="bigHeader">Capture quest</AppText>
        <AppText variant="normalBody" tone="body">
          Record a short video or pick one from your library.
        </AppText>
      </View>

      {(quest.questTitle || quest.questDescription) && (
        <View style={styles.questCard}>
          <AppText variant="mediumHeader">{quest.questTitle}</AppText>
          <AppText variant="normalBody" tone="body">
            {quest.questDescription}
          </AppText>
        </View>
      )}

      {!hasQuest ? (
        <AppText variant="smallBody" style={styles.error}>
          Quest id missing — go back and tap Start quest again.
        </AppText>
      ) : null}

      {!ImagePicker ? (
        <AppText variant="smallBody" style={styles.error}>
          Native camera modules are missing. Rebuild the iOS Dev Client with EAS.
        </AppText>
      ) : null}

      <View style={styles.actions}>
        <Button
          label="Record video"
          icon="videocam"
          loading={busy}
          disabled={!ImagePicker || !hasQuest}
          onPress={recordVideo}
        />
        <Button
          label="Choose from gallery"
          variant="outline"
          icon="photo-library"
          disabled={busy || !ImagePicker || !hasQuest}
          onPress={pickFromLibrary}
        />
      </View>

      {error ? (
        <AppText variant="smallBody" style={styles.error}>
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
  hero: {
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  questCard: {
    backgroundColor: Palette.prim,
    borderRadius: Radius.card,
    padding: Spacing.four,
    gap: Spacing.two,
  },
  actions: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    gap: Spacing.three,
    paddingBottom: Spacing.four,
  },
  error: {
    color: '#E57373',
  },
});
