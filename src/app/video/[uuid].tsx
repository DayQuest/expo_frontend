import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { PooledPlayer } from '@/components/video/pooled-player';
import { CDN_THUMBNAIL_URL, CDN_VIDEO_URL } from '@/constants/api';
import { Palette, Spacing } from '@/constants/theme';
import { firstParam } from '@/lib/route-params';

type VideoParams = {
  uuid?: string;
  uri?: string;
  thumbnailUrl?: string;
  title?: string;
  username?: string;
};

function ensureMp4(name: string) {
  if (!name) return 'default_video.mp4';
  return name.includes('.') ? name : `${name}.mp4`;
}

/**
 * Profile-grid / deep-link single video player (Flutter SingleVideoScreen parity).
 */
export default function SingleVideoScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<VideoParams>();
  const [playing, setPlaying] = useState(true);

  const uuid = firstParam(params.uuid);
  const uri = useMemo(() => {
    const fromParam = firstParam(params.uri);
    if (fromParam) return fromParam;
    if (!uuid) return '';
    return `${CDN_VIDEO_URL}/${ensureMp4(uuid)}`;
  }, [params.uri, uuid]);

  const thumbnailUrl = useMemo(() => {
    const fromParam = firstParam(params.thumbnailUrl);
    if (fromParam) return fromParam;
    if (!uuid) return undefined;
    const base = uuid.includes('.') ? uuid.slice(0, uuid.lastIndexOf('.')) : uuid;
    return `${CDN_THUMBNAIL_URL}/${base}.jpg`;
  }, [params.thumbnailUrl, uuid]);

  const title = firstParam(params.title);
  const username = firstParam(params.username);

  if (!uri) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <Button
          label="Back"
          variant="subtle"
          size="small"
          fullWidth={false}
          onPress={() => router.back()}
        />
        <AppText variant="mediumHeader">Video not found</AppText>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <PooledPlayer
        uri={uri}
        thumbnailUrl={thumbnailUrl}
        active={playing}
        onSingleTap={() => setPlaying((v) => !v)}
        onDoubleTap={() => {}}
      />

      <View style={[styles.topBar, { paddingTop: insets.top + Spacing.two }]} pointerEvents="box-none">
        <Button
          label="Back"
          variant="subtle"
          size="small"
          fullWidth={false}
          onPress={() => router.back()}
        />
      </View>

      {(title || username) && (
        <View style={[styles.meta, { paddingBottom: insets.bottom + Spacing.three }]}>
          {username ? (
            <AppText variant="smallBody" tone="body">
              @{username}
            </AppText>
          ) : null}
          {title ? <AppText variant="mediumHeader">{title}</AppText> : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Palette.base,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: Spacing.three,
    right: Spacing.three,
  },
  meta: {
    position: 'absolute',
    left: Spacing.four,
    right: Spacing.four,
    bottom: 0,
    gap: Spacing.one,
  },
});
