import { MaterialIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Animated, Pressable, Share, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { PooledPlayer } from '@/components/video/pooled-player';
import { Palette, Spacing } from '@/constants/theme';
import { downloadAndShareVideo } from '@/lib/api/download-service';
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
  const [heartVisible, setHeartVisible] = useState(false);
  const heartScale = useRef(new Animated.Value(0)).current;
  const [busyDownload, setBusyDownload] = useState(false);

  const pulseHeart = () => {
    setHeartVisible(true);
    heartScale.setValue(0.4);
    Animated.sequence([
      Animated.spring(heartScale, { toValue: 1.15, useNativeDriver: true, friction: 4 }),
      Animated.timing(heartScale, { toValue: 0, duration: 280, useNativeDriver: true }),
    ]).start(() => setHeartVisible(false));
  };

  const onDoubleTapLike = () => {
    if (!video.liked) onToggleLike();
    pulseHeart();
  };

  const onShare = async () => {
    try {
      await Share.share({
        message: `${video.title}\n${video.cdnUrl}`,
        url: video.cdnUrl,
        title: video.title || 'DayQuest',
      });
    } catch {
      onToast?.('Share cancelled.');
    }
  };

  const onDownload = async () => {
    if (busyDownload) return;
    setBusyDownload(true);
    const result = await downloadAndShareVideo({
      url: video.cdnUrl,
      title: video.title,
      uuid: video.uuid,
    });
    setBusyDownload(false);
    onToast?.(result.message);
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
          <MaterialIcons name="favorite" size={96} color="#FFFFFF" />
        </Animated.View>
      ) : null}

      <View style={styles.meta} pointerEvents="box-none">
        <Pressable onPress={onOpenProfile}>
          <AppText variant="mediumHeader">@{video.username}</AppText>
        </Pressable>
        <AppText variant="bigBody" numberOfLines={2}>
          {video.title || 'Untitled'}
        </AppText>
        {video.description ? (
          <AppText variant="normalBody" tone="body" numberOfLines={3}>
            {video.description}
          </AppText>
        ) : null}
        {video.questTitle && video.questTitle !== 'NONE' ? (
          <AppText variant="smallBody" tone="body" numberOfLines={1}>
            Quest: {video.questTitle}
          </AppText>
        ) : null}
      </View>

      <View style={styles.actions}>
        <ActionButton
          icon={video.liked ? 'thumb-up' : 'thumb-up-off-alt'}
          label={String(video.upvotes)}
          active={video.liked}
          onPress={onToggleLike}
        />
        <ActionButton
          icon={video.disliked ? 'thumb-down' : 'thumb-down-off-alt'}
          label={String(video.downvotes)}
          active={video.disliked}
          onPress={onToggleDislike}
        />
        <ActionButton icon="chat-bubble-outline" label="Chat" onPress={onOpenComments} />
        <ActionButton icon="share" label="Share" onPress={onShare} />
        <ActionButton
          icon={busyDownload ? 'hourglass-empty' : 'download'}
          label="Save"
          onPress={onDownload}
        />
        <ActionButton icon="flag" label="Report" onPress={onOpenReport} />
      </View>
    </View>
  );
}

function ActionButton({
  icon,
  label,
  active,
  onPress,
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.actionBtn} onPress={onPress}>
      <MaterialIcons name={icon} size={26} color={active ? Palette.header : '#FFFFFF'} />
      <AppText variant="smallBody">{label}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: {
    width: '100%',
    backgroundColor: '#000',
    overflow: 'hidden',
  },
  video: {
    width: '100%',
    height: '100%',
  },
  gradient: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.18)',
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
  actions: {
    position: 'absolute',
    right: Spacing.two,
    bottom: Spacing.five,
    gap: Spacing.two,
    alignItems: 'center',
  },
  actionBtn: {
    alignItems: 'center',
    gap: 2,
    minWidth: 48,
  },
});
