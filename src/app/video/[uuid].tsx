import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SocialShareSheet } from '@/components/social/social-share-sheet';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { PooledPlayer } from '@/components/video/pooled-player';
import { CDN_THUMBNAIL_URL, CDN_VIDEO_URL } from '@/constants/api';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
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
  const { palette } = useTheme();
  const { t } = useI18n();
  const { isLoggedIn, isGuest } = useAuth();
  const params = useLocalSearchParams<VideoParams>();
  const [playing, setPlaying] = useState(true);
  const [shareOpen, setShareOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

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

  if (fetching) {
    return (
      <View style={[styles.root, styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color="#FFFFFF" />
      </View>
    );
  }

  if (notFound || !uri) {
    return (
      <View style={[styles.root, styles.notFound, { paddingTop: insets.top + Spacing.two }]}>
        <Button
          label={t('common.back')}
          variant="subtle"
          size="small"
          fullWidth={false}
          onPress={goBackSafely}
        />
        <AppText variant="mediumHeader" style={styles.overlayText}>
          {t('video.notFound')}
        </AppText>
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
          label={t('common.back')}
          variant="subtle"
          size="small"
          fullWidth={false}
          onPress={goBackSafely}
        />
        {uuid ? (
          <Button
            label={t('video.actionShare')}
            icon="share"
            variant="subtle"
            size="small"
            fullWidth={false}
            onPress={() => setShareOpen(true)}
          />
        ) : null}
      </View>

      {toast ? (
        <Pressable
          style={[styles.toast, { backgroundColor: palette.prim, top: insets.top + 60 }]}
          onPress={() => setToast(null)}>
          <AppText variant="smallBody">{toast}</AppText>
        </Pressable>
      ) : null}

      {(title || username) && (
        <View style={[styles.meta, { paddingBottom: insets.bottom + Spacing.three }]}>
          {username ? (
            <Pressable
              onPress={() => router.push(`/user/${encodeURIComponent(username)}` as Href)}>
              <AppText variant="smallBody" style={styles.overlaySubtext}>
                @{username}
              </AppText>
            </Pressable>
          ) : null}
          {title ? (
            <AppText variant="mediumHeader" style={styles.overlayText}>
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
          onToast={setToast}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  notFound: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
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
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    zIndex: 20,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
  meta: {
    position: 'absolute',
    left: Spacing.four,
    right: Spacing.four,
    bottom: 0,
    gap: Spacing.one,
  },
  overlayText: {
    color: '#FFFFFF',
  },
  overlaySubtext: {
    color: 'rgba(255,255,255,0.75)',
  },
});
