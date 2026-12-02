import { router, useLocalSearchParams, type Href } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SocialShareSheet } from '@/components/social/social-share-sheet';
import { AppText } from '@/components/ui/app-text';
import { IconButton, Touchable } from '@/components/ui/touchable';
import { PooledPlayer } from '@/components/video/pooled-player';
import { CDN_THUMBNAIL_URL, CDN_VIDEO_URL } from '@/constants/api';
import { IconSize, Spacing, VideoOverlay } from '@/constants/theme';
import { VideoService } from '@/lib/api/video-service';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import type { FeedVideo } from '@/lib/models/video';
import { firstParam } from '@/lib/route-params';
import { buildVideoMeta, useWebMeta } from '@/lib/web-seo';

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
  const { t } = useI18n();
  const { isLoggedIn, isGuest } = useAuth();
  const params = useLocalSearchParams<VideoParams>();
  const [playing, setPlaying] = useState(true);
  const [shareOpen, setShareOpen] = useState(false);

  const uuid = firstParam(params.uuid);
  const paramUri = firstParam(params.uri);
  const paramThumb = firstParam(params.thumbnailUrl);
  const paramTitle = firstParam(params.title);
  const paramUsername = firstParam(params.username);

  const fetchKey = uuid && !paramUri ? uuid : '';
  const [fetchResult, setFetchResult] = useState<{
    key: string;
    video: FeedVideo | null;
  }>({ key: '', video: null });

  useEffect(() => {
    if (!fetchKey) return;

    let cancelled = false;
    (async () => {
      try {
        const video = await VideoService.getVideo(fetchKey);
        if (!cancelled) {
          setFetchResult({ key: fetchKey, video });
        }
      } catch {
        if (!cancelled) {
          setFetchResult({ key: fetchKey, video: null });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [fetchKey]);

  const goBackSafely = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace((isLoggedIn || isGuest ? '/(tabs)/video' : '/(auth)/welcome') as Href);
  }, [isGuest, isLoggedIn]);

  const fetching = Boolean(fetchKey && fetchResult.key !== fetchKey);
  const fetchedVideo = fetchKey && fetchResult.key === fetchKey ? fetchResult.video : null;
  const notFound = (!uuid && !paramUri) || Boolean(fetchKey && fetchResult.key === fetchKey && !fetchedVideo);

  let uri = '';
  if (paramUri) {
    uri = paramUri;
  } else if (fetchedVideo?.cdnUrl) {
    uri = fetchedVideo.cdnUrl;
  } else if (uuid && !notFound) {
    uri = `${CDN_VIDEO_URL}/${ensureMp4(uuid)}`;
  }

  let thumbnailUrl: string | undefined;
  if (paramThumb) {
    thumbnailUrl = paramThumb;
  } else if (fetchedVideo?.thumbnailUrl) {
    thumbnailUrl = fetchedVideo.thumbnailUrl;
  } else if (uuid && !notFound) {
    const base = uuid.includes('.') ? uuid.slice(0, uuid.lastIndexOf('.')) : uuid;
    thumbnailUrl = `${CDN_THUMBNAIL_URL}/${base}.jpg`;
  }

  const title = paramTitle || fetchedVideo?.title || '';
  const username = paramUsername || fetchedVideo?.username || '';

  useWebMeta(
    uuid && !notFound
      ? buildVideoMeta({ uuid, title, username, thumbnailUrl })
      : null,
  );

  const backButton = (
    <IconButton
      icon="arrow-back"
      color={VideoOverlay.text}
      accessibilityLabel={t('common.back')}
      onPress={goBackSafely}
      style={styles.overlayButton}
    />
  );

  if (fetching) {
    return (
      <View style={[styles.root, styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={VideoOverlay.text} />
      </View>
    );
  }

  if (notFound || !uri) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + Spacing.two }]}>
        <View style={styles.topBarStatic}>{backButton}</View>
        <View style={[styles.center, styles.notFound]}>
          <MaterialIcons name="videocam-off" size={IconSize.xl} color={VideoOverlay.textMuted} />
          <AppText variant="mediumHeader" style={styles.overlayText}>
            {t('video.notFound')}
          </AppText>
        </View>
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
        {backButton}
        {uuid ? (
          <IconButton
            icon="ios-share"
            color={VideoOverlay.text}
            accessibilityLabel={t('video.actionShare')}
            onPress={() => setShareOpen(true)}
            style={styles.overlayButton}
          />
        ) : null}
      </View>

      {(title || username) && (
        <View style={[styles.meta, { paddingBottom: insets.bottom + Spacing.three }]}>
          {username ? (
            <Touchable
              accessibilityRole="link"
              onPress={() => router.push(`/user/${encodeURIComponent(username)}` as Href)}
              style={styles.username}>
              <AppText variant="bigBody" style={[styles.overlayText, styles.shadow]}>
                @{username}
              </AppText>
            </Touchable>
          ) : null}
          {title ? (
            <AppText variant="mediumHeader" style={[styles.overlayText, styles.shadow]}>
              {title}
            </AppText>
          ) : null}
        </View>
      )}

      {uuid ? (
        <SocialShareSheet
          visible={shareOpen}
          video={{
            uuid,
            title,
            username,
            cdnUrl: uri,
          }}
          onClose={() => setShareOpen(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: VideoOverlay.background,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notFound: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  topBarStatic: {
    paddingHorizontal: Spacing.three,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: Spacing.three,
    right: Spacing.three,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  overlayButton: {
    backgroundColor: VideoOverlay.scrim,
  },
  meta: {
    position: 'absolute',
    left: Spacing.four,
    right: Spacing.four,
    bottom: 0,
    gap: Spacing.one,
  },
  username: {
    alignSelf: 'flex-start',
  },
  overlayText: {
    color: VideoOverlay.text,
  },
  shadow: {
    textShadowColor: VideoOverlay.scrim,
    textShadowRadius: 6,
    textShadowOffset: { width: 0, height: 1 },
  },
});
