import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewToken,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Sheet } from '@/components/ui/sheet';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/state-view';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toast';
import { Touchable } from '@/components/ui/touchable';
import { FeedItem } from '@/components/video/feed-item';
import { Spacing, VideoOverlay } from '@/constants/theme';
import { BlockService } from '@/lib/api/block-service';
import { ReportService } from '@/lib/api/report-service';
import { profilePictureUrl } from '@/lib/api/user-service';
import { VideoService, type VideoComment } from '@/lib/api/video-service';
import { useAuth } from '@/lib/auth/auth-context';
import { AuthService } from '@/lib/auth/auth-service';
import { haptic } from '@/lib/haptics';
import { useI18n } from '@/lib/i18n';
import type { FeedVideo } from '@/lib/models/video';

type FeedTab = 'foryou' | 'following';

function fetchTab(tab: FeedTab): Promise<FeedVideo[] | null> {
  return tab === 'foryou' ? VideoService.fetchForYou(10) : VideoService.fetchFollowing();
}

export default function VideoScreen() {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { isGuest, requireAuth } = useAuth();
  const { t } = useI18n();
  const toast = useToast();

  const [measuredHeight, setMeasuredHeight] = useState(0);
  const pageHeight = Math.max(1, measuredHeight || windowHeight - insets.top);
  const onRootLayout = useCallback((e: LayoutChangeEvent) => {
    const nextHeight = Math.round(e.nativeEvent.layout.height);
    if (nextHeight > 0) {
      setMeasuredHeight((prev) => (prev === nextHeight ? prev : nextHeight));
    }
  }, []);

  const [tab, setTab] = useState<FeedTab>('foryou');
  const [videos, setVideos] = useState<FeedVideo[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(!(tab === 'following' && isGuest));
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<VideoComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsFailed, setCommentsFailed] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [blockTarget, setBlockTarget] = useState<VideoComment | null>(null);
  const [blockBusy, setBlockBusy] = useState(false);
  const [commentReportTarget, setCommentReportTarget] = useState<VideoComment | null>(null);
  const [commentReportReason, setCommentReportReason] = useState('');
  const [commentReportBusy, setCommentReportBusy] = useState(false);
  const [myUuid, setMyUuid] = useState('');

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportLoading, setReportLoading] = useState(false);

  useEffect(() => {
    if (isGuest) {
      return;
    }
    let active = true;
    (async () => {
      const uuid = await AuthService.getUserUUID();
      if (active) setMyUuid(uuid ?? '');
    })();
    return () => {
      active = false;
    };
  }, [isGuest]);

  const loadingMoreRef = useRef(false);
  const [feedTab, setFeedTab] = useState(tab);
  if (tab !== feedTab) {
    setFeedTab(tab);
    setActiveIndex(0);
    setVideos([]);
    setLoading(!(tab === 'following' && isGuest));
    setLoadFailed(false);
  }

  const loadFeed = useCallback(
    async (nextTab: FeedTab, append = false) => {
      if (nextTab === 'following' && isGuest) {
        setVideos([]);
        setLoading(false);
        setLoadingMore(false);
        return;
      }

      if (append) {
        if (loadingMoreRef.current) return;
        loadingMoreRef.current = true;
        setLoadingMore(true);
      } else {
        // Retry: show the loading state right away so the tap visibly does something.
        setLoading(true);
        setLoadFailed(false);
      }

      try {
        const batch = await fetchTab(nextTab);
        if (batch === null) {
          if (!append) setLoadFailed(true);
          return;
        }
        setVideos((prev) => {
          if (!append) return batch;
          const seen = new Set(prev.map((v) => v.uuid));
          return [...prev, ...batch.filter((item) => !seen.has(item.uuid))];
        });
      } finally {
        setLoading(false);
        setLoadingMore(false);
        loadingMoreRef.current = false;
      }
    },
    [isGuest],
  );

  useEffect(() => {
    if (tab === 'following' && isGuest) {
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const batch = await fetchTab(tab);
        if (cancelled) return;
        if (batch === null) setLoadFailed(true);
        else setVideos(batch);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isGuest, tab]);

  const current = videos[activeIndex];

  const updateVideo = (uuid: string, updater: (video: FeedVideo) => FeedVideo) => {
    setVideos((prev) => prev.map((v) => (v.uuid === uuid ? updater(v) : v)));
  };

  const vote = async (video: FeedVideo, kind: 'like' | 'dislike') => {
    if (!requireAuth(t('guest.reasonVoteVideo'))) return;
    const { liked, disliked, upvotes, downvotes } = video;
    haptic('light');

    if (kind === 'like') {
      updateVideo(video.uuid, (v) => ({
        ...v,
        liked: !liked,
        upvotes: liked ? Math.max(0, upvotes - 1) : upvotes + 1,
        disliked: liked ? disliked : false,
        downvotes: !liked && disliked ? Math.max(0, downvotes - 1) : downvotes,
      }));
    } else {
      updateVideo(video.uuid, (v) => ({
        ...v,
        disliked: !disliked,
        downvotes: disliked ? Math.max(0, downvotes - 1) : downvotes + 1,
        liked: disliked ? liked : false,
        upvotes: !disliked && liked ? Math.max(0, upvotes - 1) : upvotes,
      }));
    }

    const action =
      kind === 'like' ? (liked ? 'unlike' : 'like') : disliked ? 'undislike' : 'dislike';
    const ok = await VideoService.vote(video.uuid, action);
    if (!ok) {
      updateVideo(video.uuid, (v) => ({ ...v, liked, disliked, upvotes, downvotes }));
      toast.error(t('video.voteError'));
    }
  };

  const loadComments = async (videoUuid: string) => {
    setCommentsLoading(true);
    setCommentsFailed(false);
    try {
      const list = await VideoService.getComments(videoUuid);
      if (list === null) setCommentsFailed(true);
      else setComments(list);
    } finally {
      setCommentsLoading(false);
    }
  };

  const openComments = (video: FeedVideo) => {
    setCommentsOpen(true);
    setComments([]);
    setCommentText('');
    void loadComments(video.uuid);
  };

  const submitComment = async () => {
    if (!requireAuth(t('guest.reasonComment'))) return;
    if (!current || !commentText.trim()) return;
    setPostingComment(true);
    try {
      const ok = await VideoService.postComment(current.uuid, commentText.trim());
      if (!ok) {
        toast.error(t('video.commentError'));
        return;
      }
      setCommentText('');
      await loadComments(current.uuid);
    } finally {
      setPostingComment(false);
    }
  };

  const submitReport = async () => {
    if (!requireAuth(t('guest.reasonReportVideo'))) return;
    if (!current || !reportReason.trim()) return;
    setReportLoading(true);
    try {
      const ok = await VideoService.reportVideo(current.uuid, reportReason.trim());
      if (ok) {
        setReportOpen(false);
        setReportReason('');
        toast.success(t('video.reportSuccess'));
      } else {
        // Keep the sheet open with the typed reason so the user can retry.
        toast.error(t('video.reportError'));
      }
    } finally {
      setReportLoading(false);
    }
  };

  const confirmBlock = async () => {
    const targetUuid = blockTarget?.userUuid ? String(blockTarget.userUuid) : '';
    if (!targetUuid || targetUuid === myUuid || blockBusy) return;
    setBlockBusy(true);
    try {
      const ok = await BlockService.block(targetUuid);
      if (!ok) {
        toast.error(t('video.commentBlockError'));
        return;
      }
      setBlockTarget(null);
      setComments((prev) => prev.filter((entry) => String(entry.userUuid ?? '') !== targetUuid));
      toast.success(t('video.commentBlocked'));
    } finally {
      setBlockBusy(false);
    }
  };

  const submitCommentReport = async () => {
    if (!requireAuth(t('guest.reasonComment'))) return;
    const commentId = commentReportTarget?.id ? String(commentReportTarget.id) : '';
    if (!commentId || !commentReportReason.trim() || commentReportBusy) return;
    setCommentReportBusy(true);
    try {
      const ok = await ReportService.reportComment(commentId, commentReportReason.trim());
      if (ok) {
        setCommentReportTarget(null);
        setCommentReportReason('');
        toast.success(t('video.commentReported'));
      } else {
        toast.error(t('video.commentReportError'));
      }
    } finally {
      setCommentReportBusy(false);
    }
  };

  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems[0];
    if (first?.index != null) setActiveIndex(first.index);
  }, []);

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.round(e.nativeEvent.contentOffset.y / pageHeight);
    if (index !== activeIndex) setActiveIndex(index);
    if (index >= videos.length - 3 && tab === 'foryou') {
      loadFeed('foryou', true);
    }
  };

  const renderBody = () => {
    if (tab === 'following' && isGuest) {
      return (
        <View style={styles.center}>
          <AppText variant="mediumHeader" style={[styles.centerText, styles.overlayText]}>
            {t('guest.followingTitle')}
          </AppText>
          <AppText variant="normalBody" style={[styles.centerText, styles.overlayMuted]}>
            {t('guest.followingBody')}
          </AppText>
          <Button
            label={t('auth.logIn')}
            size="medium"
            fullWidth={false}
            onPress={() => router.push('/(auth)/login')}
          />
        </View>
      );
    }
    if (loading && videos.length === 0) {
      return (
        <View style={styles.center}>
          <ActivityIndicator color={VideoOverlay.text} />
        </View>
      );
    }
    if (loadFailed && videos.length === 0) {
      return (
        <View style={styles.center}>
          <AppText variant="normalBody" style={[styles.centerText, styles.overlayMuted]}>
            {t('video.loadError')}
          </AppText>
          <Button
            label={t('common.retry')}
            icon="refresh"
            size="medium"
            fullWidth={false}
            onPress={() => loadFeed(tab, false)}
          />
        </View>
      );
    }
    if (videos.length === 0) {
      return (
        <View style={styles.center}>
          <AppText variant="normalBody" style={[styles.centerText, styles.overlayMuted]}>
            {tab === 'foryou' ? t('video.emptyForYou') : t('video.emptyFollowing')}
          </AppText>
          <Button
            label={t('common.refresh')}
            icon="refresh"
            variant="outline"
            size="medium"
            fullWidth={false}
            onPress={() => loadFeed(tab, false)}
          />
        </View>
      );
    }
    return (
      <FlatList
        data={videos}
        keyExtractor={(item, index) => `${item.uuid}-${index}`}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={pageHeight}
        decelerationRate="fast"
        getItemLayout={(_, index) => ({
          length: pageHeight,
          offset: pageHeight * index,
          index,
        })}
        onMomentumScrollEnd={onScrollEnd}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={{ itemVisiblePercentThreshold: 80 }}
        onEndReached={() => {
          if (tab === 'foryou') loadFeed('foryou', true);
        }}
        onEndReachedThreshold={0.6}
        ListFooterComponent={
          loadingMore ? (
            <View style={styles.footer}>
              <ActivityIndicator color={VideoOverlay.text} />
            </View>
          ) : null
        }
        renderItem={({ item, index }) => (
          <FeedItem
            video={item}
            height={pageHeight}
            active={index === activeIndex}
            shouldMountPlayer={Math.abs(index - activeIndex) <= 1}
            onToggleLike={() => vote(item, 'like')}
            onToggleDislike={() => vote(item, 'dislike')}
            onOpenComments={() => openComments(item)}
            onOpenReport={() => {
              if (!requireAuth(t('guest.reasonReportVideo'))) return;
              setReportReason('');
              setReportOpen(true);
            }}
            onOpenProfile={() => {
              if (!item.username) return;
              router.push(`/user/${encodeURIComponent(item.username)}` as Href);
            }}
            onToast={toast.show}
          />
        )}
      />
    );
  };

  const renderComments = () => {
    if (commentsLoading && comments.length === 0) {
      return (
        <View style={styles.commentSkeleton}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={styles.commentRow}>
              <Skeleton width={32} height={32} radius={16} />
              <View style={styles.commentBody}>
                <Skeleton width="30%" height={12} />
                <Skeleton width="80%" height={14} />
              </View>
            </View>
          ))}
        </View>
      );
    }
    if (commentsFailed) {
      return (
        <ErrorState
          compact
          retrying={commentsLoading}
          onRetry={() => current && loadComments(current.uuid)}
        />
      );
    }
    if (comments.length === 0) {
      return <EmptyState compact icon="chat-bubble-outline" title={t('video.noComments')} />;
    }
    return comments.map((item, i) => {
      const authorUuid = item.userUuid ? String(item.userUuid) : '';
      const canAct = Boolean(authorUuid) && authorUuid !== myUuid && !isGuest;
      const canReport = canAct && Boolean(item.id);
      const name = item.username ?? t('common.unknown');
      return (
        <View key={item.id ? String(item.id) : `c-${i}`} style={styles.commentRow}>
          <Avatar
            size={32}
            name={item.username}
            uri={item.username ? profilePictureUrl(item.username) : null}
          />
          <View style={styles.commentBody}>
            <View style={styles.commentHeader}>
              <AppText variant="smallBody" style={styles.commentAuthor} numberOfLines={1}>
                @{name}
              </AppText>
              {canAct ? (
                <View style={styles.commentActions}>
                  {canReport ? (
                    <Touchable
                      onPress={() => {
                        setCommentReportTarget(item);
                        setCommentReportReason('');
                      }}
                      style={styles.commentAction}>
                      <AppText variant="smallBody" tone="body">
                        {t('video.reportComment')}
                      </AppText>
                    </Touchable>
                  ) : null}
                  <Touchable onPress={() => setBlockTarget(item)} style={styles.commentAction}>
                    <AppText variant="smallBody" tone="danger">
                      {t('video.blockCommentAuthor')}
                    </AppText>
                  </Touchable>
                </View>
              ) : null}
            </View>
            <AppText variant="normalBody" tone="body">
              {item.content ?? ''}
            </AppText>
          </View>
        </View>
      );
    });
  };

  return (
    <View style={styles.root} onLayout={onRootLayout}>
      <View style={[styles.tabs, { paddingTop: insets.top }]} pointerEvents="box-none">
        <SegmentedControl
          variant="overlay"
          value={tab}
          onChange={setTab}
          options={[
            { key: 'foryou', label: t('video.tabForYou') },
            { key: 'following', label: t('video.tabFollowing') },
          ]}
        />
      </View>

      {renderBody()}

      <Sheet
        visible={commentsOpen}
        onClose={() => setCommentsOpen(false)}
        title={t('video.commentsTitle', { count: comments.length })}>
        <View style={styles.commentList}>{renderComments()}</View>
        {isGuest ? (
          <Button
            label={t('guest.reasonComment')}
            size="medium"
            variant="outline"
            onPress={() => {
              setCommentsOpen(false);
              requireAuth(t('guest.reasonComment'));
            }}
          />
        ) : (
          <View style={styles.composer}>
            <TextField
              placeholder={t('video.addCommentLabel')}
              accessibilityLabel={t('video.addCommentLabel')}
              value={commentText}
              onChangeText={setCommentText}
              editable={!postingComment}
              onSubmitEditing={submitComment}
              returnKeyType="send"
              containerStyle={styles.composerField}
            />
            <Button
              label={t('common.send')}
              size="medium"
              icon="send"
              fullWidth={false}
              loading={postingComment}
              disabled={!commentText.trim()}
              onPress={submitComment}
            />
          </View>
        )}
      </Sheet>

      <Sheet
        visible={Boolean(blockTarget)}
        onClose={() => !blockBusy && setBlockTarget(null)}
        dismissible={!blockBusy}
        placement="center"
        title={t('profile.blockConfirmTitle', {
          username: blockTarget?.username ?? t('common.unknown'),
        })}
        description={t('profile.blockConfirmBody')}>
        <Button
          label={t('video.blockCommentAuthor')}
          variant="danger"
          loading={blockBusy}
          onPress={confirmBlock}
        />
        <Button
          label={t('common.cancel')}
          variant="subtle"
          size="medium"
          disabled={blockBusy}
          onPress={() => setBlockTarget(null)}
        />
      </Sheet>

      <Sheet
        visible={Boolean(commentReportTarget)}
        onClose={() => !commentReportBusy && setCommentReportTarget(null)}
        dismissible={!commentReportBusy}
        title={t('video.commentReportTitle', {
          username: commentReportTarget?.username ?? t('common.unknown'),
        })}>
        <TextField
          label={t('video.commentReportReasonLabel')}
          value={commentReportReason}
          onChangeText={setCommentReportReason}
          editable={!commentReportBusy}
          multiline
          style={styles.reportInput}
        />
        <Button
          label={t('video.submitCommentReport')}
          variant="danger"
          loading={commentReportBusy}
          disabled={!commentReportReason.trim()}
          onPress={submitCommentReport}
        />
        <Button
          label={t('common.cancel')}
          variant="subtle"
          size="medium"
          disabled={commentReportBusy}
          onPress={() => setCommentReportTarget(null)}
        />
      </Sheet>

      <Sheet
        visible={reportOpen}
        onClose={() => !reportLoading && setReportOpen(false)}
        dismissible={!reportLoading}
        title={t('video.reportTitle')}>
        <TextField
          label={t('video.reportReasonLabel')}
          value={reportReason}
          onChangeText={setReportReason}
          editable={!reportLoading}
          multiline
          style={styles.reportInput}
        />
        <Button
          label={t('video.submitReport')}
          variant="danger"
          loading={reportLoading}
          disabled={!reportReason.trim()}
          onPress={submitReport}
        />
        <Button
          label={t('common.cancel')}
          variant="subtle"
          size="medium"
          disabled={reportLoading}
          onPress={() => setReportOpen(false)}
        />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: VideoOverlay.background,
  },
  tabs: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    alignItems: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  centerText: {
    textAlign: 'center',
  },
  overlayText: {
    color: VideoOverlay.text,
  },
  overlayMuted: {
    color: VideoOverlay.textMuted,
  },
  footer: {
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentList: {
    gap: Spacing.three,
  },
  commentSkeleton: {
    gap: Spacing.three,
  },
  commentRow: {
    flexDirection: 'row',
    gap: Spacing.two + Spacing.one,
  },
  commentBody: {
    flex: 1,
    gap: Spacing.one,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  commentAuthor: {
    flexShrink: 1,
  },
  commentActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  commentAction: {
    minHeight: 32,
    justifyContent: 'center',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  composerField: {
    flex: 1,
  },
  reportInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
});
