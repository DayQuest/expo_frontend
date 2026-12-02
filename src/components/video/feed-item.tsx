import { MaterialIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';

import { SocialShareSheet } from '@/components/social/social-share-sheet';
import { AppText } from '@/components/ui/app-text';
import { Touchable } from '@/components/ui/touchable';
import { PooledPlayer } from '@/components/video/pooled-player';
import { MinTouch, Radius, Spacing, VideoOverlay } from '@/constants/theme';
import { downloadAndShareVideo } from '@/lib/api/download-service';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import type { FeedVideo } from '@/lib/models/video';

type FeedItemProps = {
  video: FeedVideo;
  height: number;
  active: boolean;
  shouldMountPlayer: boolean;
  onToggleLike: () => void;
  onToggleDislike: () => void;
  onOpenComments: () => void;
  onOpenReport: () => void;
  onOpenProfile: () => void;
  onToast?: (message: string) => void;
};

export function FeedItem({
  video,
  height,
  active,
  shouldMountPlayer,
  onToggleLike,
  onToggleDislike,
  onOpenComments,
  onOpenReport,
  onOpenProfile,
  onToast,
}: FeedItemProps) {
  const { requireAuth } = useAuth();
  const { t } = useI18n();
  const [heartVisible, setHeartVisible] = useState(false);
  const [heartScale] = useState(() => new Animated.Value(0));
  const [busyDownload, setBusyDownload] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const pulseHeart = () => {
    setHeartVisible(true);
    heartScale.setValue(0.4);
    Animated.sequence([
      Animated.spring(heartScale, { toValue: 1.15, useNativeDriver: true, friction: 4 }),
      Animated.timing(heartScale, { toValue: 0, duration: 280, useNativeDriver: true }),
    ]).start(() => setHeartVisible(false));
  };

  const onDoubleTapLike = () => {
    if (!requireAuth(t('guest.reasonVoteVideo'))) return;
    if (!video.liked) onToggleLike();
    pulseHeart();
  };

  const onShare = () => {
    setShareOpen(true);
  };

  const onDownload = async () => {
    if (busyDownload) return;
    setBusyDownload(true);
    try {
      const result = await downloadAndShareVideo({
        url: video.cdnUrl,
        title: video.title,
        uuid: video.uuid,
      });
      onToast?.(result.message);
    } finally {
      // Always clear, so a thrown download can't leave the button stuck busy.
      setBusyDownload(false);
    }
  };

  return (
    <View style={[styles.page, { height }]}>
      {shouldMountPlayer ? (
        <PooledPlayer
          uri={video.cdnUrl}
          thumbnailUrl={video.thumbnailUrl}
          active={active}
          onSingleTap={() => {}}
          onDoubleTap={onDoubleTapLike}
        />
      ) : (
        <Image
          source={{ uri: video.thumbnailUrl }}
          style={styles.video}
          contentFit="cover"
          recyclingKey={video.uuid}
        />
      )}

      <View style={styles.gradient} pointerEvents="none" />

      {heartVisible ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.heartWrap, { transform: [{ scale: heartScale }] }]}>
          <MaterialIcons name="favorite" size={96} color={VideoOverlay.text} />
        </Animated.View>
      ) : null}

      <View style={styles.meta} pointerEvents="box-none">
        <Touchable accessibilityRole="link" onPress={onOpenProfile} style={styles.username}>
          <AppText variant="mediumHeader" style={[styles.overlayText, styles.shadow]}>
            @{video.username}
          </AppText>
        </Touchable>
        <AppText variant="bigBody" style={[styles.overlayText, styles.shadow]} numberOfLines={2}>
          {video.title || t('video.untitled')}
        </AppText>
        {video.description ? (
          <AppText variant="normalBody" style={styles.overlaySubtext} numberOfLines={3}>
            {video.description}
          </AppText>
        ) : null}
        {video.questTitle && video.questTitle !== 'NONE' ? (
          <AppText variant="smallBody" style={styles.overlaySubtext} numberOfLines={1}>
            {t('video.questPrefix', { title: video.questTitle })}
          </AppText>
        ) : null}
      </View>

      <View style={styles.actions}>
        <ActionButton
          icon={video.liked ? 'thumb-up' : 'thumb-up-off-alt'}
          label={String(video.upvotes)}
          a11yLabel={t('video.a11yUpvote', { count: video.upvotes })}
          active={video.liked}
          onPress={onToggleLike}
        />
        <ActionButton
          icon={video.disliked ? 'thumb-down' : 'thumb-down-off-alt'}
          label={String(video.downvotes)}
          a11yLabel={t('video.a11yDownvote', { count: video.downvotes })}
          active={video.disliked}
          onPress={onToggleDislike}
        />
        <ActionButton icon="chat-bubble-outline" label={t('video.actionChat')} onPress={onOpenComments} />
        <ActionButton icon="share" label={t('video.actionShare')} onPress={onShare} />
        <ActionButton
          icon={busyDownload ? 'hourglass-empty' : 'download'}
          label={t('video.actionSave')}
          onPress={onDownload}
        />
        <ActionButton icon="flag" label={t('video.actionReport')} onPress={onOpenReport} />
      </View>

      <SocialShareSheet
        visible={shareOpen}
        video={{
          uuid: video.uuid,
          title: video.title,
          username: video.username,
          cdnUrl: video.cdnUrl,
        }}
        onClose={() => setShareOpen(false)}
        onToast={onToast}
      />
    </View>
  );
}

// On/off state for a toggle button. React Native Web drops accessibilityState.selected
// on role=button, so the web gets aria-pressed (the ARIA attribute for toggle buttons).
export function toggleA11y(active: boolean | undefined): object {
  if (active === undefined) return {};
  return Platform.OS === 'web' ? { 'aria-pressed': active } : { accessibilityState: { selected: active } };
}

function ActionButton({
  icon,
  label,
  a11yLabel,
  active,
  onPress,
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  /** What a screen reader says; defaults to the visible label. Needed when that is just a number. */
  a11yLabel?: string;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Touchable
      style={styles.actionBtn}
      onPress={onPress}
      haptic="light"
      hitSlop={0}
      accessibilityLabel={a11yLabel ?? label}
      {...toggleA11y(active)}>
      {/* Active = filled white bubble (monochrome "on"); idle = translucent scrim for contrast on bright video. */}
      <View
        style={[
          styles.actionBubble,
          { backgroundColor: active ? VideoOverlay.text : VideoOverlay.scrim },
        ]}>
        <MaterialIcons
          name={icon}
          size={24}
          color={active ? VideoOverlay.background : VideoOverlay.text}
        />
      </View>
      <AppText variant="smallBody" style={[styles.overlayText, styles.shadow]}>
        {label}
      </AppText>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  page: {
    width: '100%',
    backgroundColor: VideoOverlay.background,
    overflow: 'hidden',
  },
  video: {
    width: '100%',
    height: '100%',
  },
  gradient: {
    ...StyleSheet.absoluteFill,
    backgroundColor: VideoOverlay.scrimSoft,
  },
  heartWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    position: 'absolute',
    left: Spacing.three,
    right: 88,
    bottom: Spacing.five,
    gap: Spacing.one,
  },
  overlayText: {
    color: VideoOverlay.text,
  },
  overlaySubtext: {
    color: VideoOverlay.textMuted,
  },
  actions: {
    position: 'absolute',
    right: Spacing.two,
    bottom: Spacing.five,
    gap: Spacing.two,
    alignItems: 'center',
  },
  actionBtn: {
    alignItems: 'center',
    gap: Spacing.one,
    minWidth: 48,
  },
  actionBubble: {
    width: MinTouch,
    height: MinTouch,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  username: {
    alignSelf: 'flex-start',
  },
  shadow: {
    textShadowColor: VideoOverlay.scrim,
    textShadowRadius: 6,
    textShadowOffset: { width: 0, height: 1 },
  },
});
