import { MaterialIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';

import { SocialShareSheet } from '@/components/social/social-share-sheet';
import { AppText } from '@/components/ui/app-text';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { EdgeFade } from '@/components/ui/edge-fade';
import { ListRow } from '@/components/ui/list-row';
import { Sheet } from '@/components/ui/sheet';
import { Touchable } from '@/components/ui/touchable';
import { PooledPlayer } from '@/components/video/pooled-player';
import { FontFamily, Radius, Spacing, VideoOverlay } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { downloadAndShareVideo } from '@/lib/api/download-service';
import { profilePictureUrl } from '@/lib/api/user-service';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import type { FeedVideo } from '@/lib/models/video';

type FeedItemProps = {
  video: FeedVideo;
  height: number;
  active: boolean;
  shouldMountPlayer: boolean;
  onToggleLike: () => void;
  onOpenComments: () => void;
  onOpenReport: () => void;
  onOpenProfile: () => void;
  onToast?: (message: string) => void;
};

/** Distance of the action rail from the bottom edge: clear of thumbs and the home indicator. */
const RAIL_BOTTOM = 88;
const ICON = 30;

/** 1234 -> "1.2K". Falls back to the plain number where Intl compact is missing. */
export function formatCount(n: number): string {
  try {
    return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  } catch {
    return String(n);
  }
}

export function FeedItem({
  video,
  height,
  active,
  shouldMountPlayer,
  onToggleLike,
  onOpenComments,
  onOpenReport,
  onOpenProfile,
  onToast,
}: FeedItemProps) {
  const { requireAuth } = useAuth();
  const { palette } = useTheme();
  const { t } = useI18n();
  const [heartVisible, setHeartVisible] = useState(false);
  const [heartScale] = useState(() => new Animated.Value(0));
  const [busyDownload, setBusyDownload] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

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

  const hasQuest = Boolean(video.questTitle && video.questTitle !== 'NONE');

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

      {/* Fades only where text sits, so the video itself stays bright and uncovered. */}
      <EdgeFade edge="top" size={120} strength={0.4} />
      <EdgeFade edge="bottom" size={Math.round(height * 0.42)} strength={0.65} />

      {heartVisible ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.heartWrap, { transform: [{ scale: heartScale }] }]}>
          {/* Same glyph as the upvote it counts as, so the gesture teaches the button. */}
          <MaterialIcons name="thumb-up" size={96} color={palette.accent} style={styles.iconShadow} />
        </Animated.View>
      ) : null}

      <View style={styles.meta} pointerEvents="box-none">
        <Touchable accessibilityRole="link" onPress={onOpenProfile} style={styles.username}>
          <AppText variant="bigBody" style={[styles.overlayText, styles.bold, styles.shadow]}>
            @{video.username}
          </AppText>
        </Touchable>
        <AppText variant="normalBody" style={[styles.overlayText, styles.shadow]} numberOfLines={2}>
          {video.title || t('video.untitled')}
        </AppText>
        {video.description ? (
          <AppText variant="normalBody" style={[styles.overlaySubtext, styles.shadow]} numberOfLines={2}>
            {video.description}
          </AppText>
        ) : null}
        {hasQuest ? (
          <View style={styles.questChip}>
            <MaterialIcons name="flag" size={14} color={palette.accent} />
            <AppText variant="smallBody" style={styles.overlayText} numberOfLines={1}>
              {video.questTitle}
            </AppText>
          </View>
        ) : null}
      </View>

      <View style={styles.rail}>
        <Touchable
          accessibilityRole="link"
          accessibilityLabel={`@${video.username}`}
          onPress={onOpenProfile}
          style={styles.avatarBtn}>
          <Avatar
            size={44}
            name={video.username}
            uri={video.username ? profilePictureUrl(video.username) : null}
            style={styles.avatar}
          />
        </Touchable>
        {/* No dislike in the feed: downvotes invite pile-ons and scare off first posts. */}
        {/* Filled glyphs throughout: outline icons at this size read thin and clunky over video. */}
        <RailButton
          icon="thumb-up"
          color={video.liked ? palette.accent : VideoOverlay.text}
          count={video.upvotes}
          a11yLabel={t(video.upvotes === 1 ? 'video.a11yUpvote_one' : 'video.a11yUpvote', {
            count: video.upvotes,
          })}
          active={video.liked}
          onPress={onToggleLike}
        />
        <RailButton icon="chat-bubble" a11yLabel={t('video.actionChat')} onPress={onOpenComments} />
        <RailButton icon="reply" mirrored a11yLabel={t('video.actionShare')} onPress={() => setShareOpen(true)} />
        <RailButton icon="more-horiz" a11yLabel={t('video.moreMenuLabel')} onPress={() => setMoreOpen(true)} />
      </View>

      <Sheet visible={moreOpen} onClose={() => setMoreOpen(false)}>
        <ListRow
          title={busyDownload ? t('video.saving') : t('video.actionSave')}
          icon={busyDownload ? 'hourglass-empty' : 'download'}
          chevron={false}
          onPress={() => {
            setMoreOpen(false);
            void onDownload();
          }}
        />
        <ListRow
          title={t('video.reportTitle')}
          icon="flag"
          destructive
          chevron={false}
          onPress={() => {
            setMoreOpen(false);
            onOpenReport();
          }}
        />
        <Button
          label={t('common.cancel')}
          variant="subtle"
          size="medium"
          onPress={() => setMoreOpen(false)}
        />
      </Sheet>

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

/** Icon-only rail button. Only the like shows a number; the rest speak through a11yLabel. */
function RailButton({
  icon,
  a11yLabel,
  count,
  color = VideoOverlay.text,
  active,
  mirrored = false,
  onPress,
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  a11yLabel: string;
  count?: number;
  color?: string;
  active?: boolean;
  /** Flip horizontally: "reply" mirrored is the curved forward arrow people read as share. */
  mirrored?: boolean;
  onPress: () => void;
}) {
  return (
    <Touchable
      style={styles.railBtn}
      onPress={onPress}
      haptic="light"
      hitSlop={6}
      accessibilityLabel={a11yLabel}
      {...toggleA11y(active)}>
      <MaterialIcons
        name={icon}
        size={ICON}
        color={color}
        style={[styles.iconShadow, mirrored ? styles.mirrored : null]}
      />
      {count !== undefined ? (
        <AppText variant="smallBody" style={[styles.overlayText, styles.bold, styles.shadow]}>
          {formatCount(count)}
        </AppText>
      ) : null}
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
  heartWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    position: 'absolute',
    left: Spacing.three,
    right: 76,
    bottom: Spacing.four,
    gap: Spacing.one + Spacing.half,
  },
  overlayText: {
    color: VideoOverlay.text,
  },
  overlaySubtext: {
    color: VideoOverlay.textMuted,
  },
  bold: {
    // The custom font ships per-weight families; fontWeight alone is ignored on Android.
    fontFamily: FontFamily.bold,
  },
  questChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    gap: Spacing.one,
    marginTop: Spacing.one,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two + Spacing.half,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  rail: {
    position: 'absolute',
    right: Spacing.two,
    bottom: RAIL_BOTTOM,
    width: 60,
    gap: Spacing.two + Spacing.one,
    alignItems: 'center',
  },
  avatarBtn: {
    marginBottom: Spacing.two,
  },
  avatar: {
    borderWidth: 2,
    borderColor: VideoOverlay.text,
  },
  railBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 48,
    minHeight: 44,
    gap: Spacing.half,
  },
  username: {
    alignSelf: 'flex-start',
  },
  mirrored: {
    transform: [{ scaleX: -1 }],
  },
  shadow: {
    textShadowColor: 'rgba(0, 0, 0, 0.5)',
    textShadowRadius: 4,
    textShadowOffset: { width: 0, height: 1 },
  },
  iconShadow: {
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowRadius: 6,
    textShadowOffset: { width: 0, height: 1 },
  },
});
