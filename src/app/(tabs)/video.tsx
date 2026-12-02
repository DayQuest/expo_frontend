import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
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
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { FeedItem } from '@/components/video/feed-item';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { BlockService } from '@/lib/api/block-service';
import { ReportService } from '@/lib/api/report-service';
import { VideoService, type VideoComment } from '@/lib/api/video-service';
import { useAuth } from '@/lib/auth/auth-context';
import { AuthService } from '@/lib/auth/auth-service';
import { useI18n } from '@/lib/i18n';
import type { FeedVideo } from '@/lib/models/video';

type FeedTab = 'foryou' | 'following';

export default function VideoScreen() {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { isGuest, requireAuth } = useAuth();
  const { palette } = useTheme();
  const { t } = useI18n();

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
  const [error, setError] = useState<string | null>(null);

  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<VideoComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [commentBlockBusy, setCommentBlockBusy] = useState<string | null>(null);
  const [commentReportTarget, setCommentReportTarget] = useState<VideoComment | null>(null);
  const [commentReportReason, setCommentReportReason] = useState('');
  const [commentReportBusy, setCommentReportBusy] = useState(false);
  const [myUuid, setMyUuid] = useState('');

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportLoading, setReportLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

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
    setError(null);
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
      }

      try {
        const batch =
          nextTab === 'foryou'
            ? await VideoService.fetchForYou(10)
            : await VideoService.fetchFollowing();

        if (!append && batch.length === 0) {
          setError(
            nextTab === 'foryou'
              ? t('video.emptyForYou')
              : t('video.emptyFollowing'),
          );
        }

        setVideos((prev) => {
          if (!append) return batch;
          const seen = new Set(prev.map((v) => v.uuid));
          const merged = [...prev];
          for (const item of batch) {
            if (!seen.has(item.uuid)) merged.push(item);
          }
          return merged;
        });
      } catch {
        if (!append) setError(t('video.loadError'));
      } finally {
        setLoading(false);
        setLoadingMore(false);
        loadingMoreRef.current = false;
      }
    },
    [isGuest, t],
  );

  useEffect(() => {
    if (tab === 'following' && isGuest) {
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const batch =
          tab === 'foryou'
            ? await VideoService.fetchForYou(10)
            : await VideoService.fetchFollowing();
        if (cancelled) return;
        if (batch.length === 0) {
          setError(
            tab === 'foryou'
              ? t('video.emptyForYou')
              : t('video.emptyFollowing'),
          );
        }
        setVideos(batch);
      } catch {
        if (!cancelled) setError(t('video.loadError'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isGuest, tab, t]);

  const current = videos[activeIndex];

  const updateVideo = (uuid: string, updater: (video: FeedVideo) => FeedVideo) => {
    setVideos((prev) => prev.map((v) => (v.uuid === uuid ? updater(v) : v)));
  };

  const onToggleLike = async (video: FeedVideo) => {
    if (!requireAuth(t('guest.reasonVoteVideo'))) return;
    const liked = video.liked;
    const disliked = video.disliked;
    const upvotes = video.upvotes;
    const downvotes = video.downvotes;
    const action = liked ? 'unlike' : 'like';

    updateVideo(video.uuid, (v) => ({
      ...v,
      liked: !liked,
      upvotes: liked ? Math.max(0, upvotes - 1) : upvotes + 1,
      disliked: liked ? disliked : false,
      downvotes: !liked && disliked ? Math.max(0, downvotes - 1) : downvotes,
    }));

    const ok = await VideoService.vote(video.uuid, action);
    if (!ok) {
      updateVideo(video.uuid, (v) => ({
        ...v,
        liked,
        disliked,
        upvotes,
        downvotes,
      }));
      setToast(t('video.voteError'));
    }
  };

  const onToggleDislike = async (video: FeedVideo) => {
    if (!requireAuth(t('guest.reasonVoteVideo'))) return;
    const liked = video.liked;
    const disliked = video.disliked;
    const upvotes = video.upvotes;
    const downvotes = video.downvotes;
    const action = disliked ? 'undislike' : 'dislike';

    updateVideo(video.uuid, (v) => ({
      ...v,
      disliked: !disliked,
      downvotes: disliked ? Math.max(0, downvotes - 1) : downvotes + 1,
      liked: disliked ? liked : false,
      upvotes: !disliked && liked ? Math.max(0, upvotes - 1) : upvotes,
    }));

    const ok = await VideoService.vote(video.uuid, action);
    if (!ok) {
      updateVideo(video.uuid, (v) => ({
        ...v,
        liked,
        disliked,
        upvotes,
        downvotes,
      }));
      setToast(t('video.voteError'));
    }
  };

  const openComments = async (video: FeedVideo) => {
    setCommentsOpen(true);
    setCommentsLoading(true);
    setCommentText('');
    try {
      setComments(await VideoService.getComments(video.uuid));
    } finally {
      setCommentsLoading(false);
    }
  };

  const submitComment = async () => {
    if (!requireAuth(t('guest.reasonComment'))) return;
    if (!current || !commentText.trim()) return;
    setPostingComment(true);
    try {
      const ok = await VideoService.postComment(current.uuid, commentText.trim());
      if (!ok) {
        setToast(t('video.commentError'));
        return;
      }
      setCommentText('');
      setComments(await VideoService.getComments(current.uuid));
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
      setReportOpen(false);
      setReportReason('');
      setToast(ok ? t('video.reportSuccess') : t('video.reportError'));
    } finally {
      setReportLoading(false);
    }
  };

  const blockCommentAuthor = async (comment: VideoComment) => {
    if (!requireAuth(t('guest.reasonComment'))) return;
    const targetUuid = comment.userUuid ? String(comment.userUuid) : '';
    if (!targetUuid || targetUuid === myUuid || commentBlockBusy) return;
    setCommentBlockBusy(targetUuid);
    try {
      const ok = await BlockService.block(targetUuid);
      if (!ok) {
        setToast(t('video.commentBlockError'));
        return;
      }
      setComments((prev) => prev.filter((entry) => String(entry.userUuid ?? '') !== targetUuid));
      if (current) {
        setComments(await VideoService.getComments(current.uuid));
      }
      setToast(t('video.commentBlocked'));
    } finally {
      setCommentBlockBusy(null);
    }
  };

  const submitCommentReport = async () => {
    if (!requireAuth(t('guest.reasonComment'))) return;
    const commentId = commentReportTarget?.id ? String(commentReportTarget.id) : '';
    if (!commentId || !commentReportReason.trim() || commentReportBusy) return;
    setCommentReportBusy(true);
    try {
      const ok = await ReportService.reportComment(commentId, commentReportReason.trim());
      setToast(ok ? t('video.commentReported') : t('video.commentReportError'));
      if (ok) {
        setCommentReportTarget(null);
        setCommentReportReason('');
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

  return (
    <View style={styles.root} onLayout={onRootLayout}>
      <View style={[styles.tabs, { paddingTop: insets.top + Spacing.one }]}>
        <Pressable onPress={() => setTab('foryou')} style={styles.tabBtn}>
          <AppText
            variant="smallBody"
            style={{ color: tab === 'foryou' ? '#FFFFFF' : 'rgba(255,255,255,0.65)' }}>
            {t('video.tabForYou')}
          </AppText>
        </Pressable>
        <Pressable onPress={() => setTab('following')} style={styles.tabBtn}>
          <AppText
            variant="smallBody"
            style={{ color: tab === 'following' ? '#FFFFFF' : 'rgba(255,255,255,0.65)' }}>
            {t('video.tabFollowing')}
          </AppText>
        </Pressable>
      </View>

      {toast ? (
        <Pressable
          style={[styles.toast, { backgroundColor: palette.prim }]}
          onPress={() => setToast(null)}>
          <AppText variant="smallBody">{toast}</AppText>
        </Pressable>
      ) : null}

      {tab === 'following' && isGuest ? (
        <View style={styles.center}>
          <AppText variant="mediumHeader" style={styles.whiteText}>
            {t('guest.followingTitle')}
          </AppText>
          <AppText variant="normalBody" style={[styles.centerText, styles.mutedWhiteText]}>
            {t('guest.followingBody')}
          </AppText>
          <Button
            label={t('auth.logIn')}
            size="medium"
            fullWidth={false}
            onPress={() => router.push('/(auth)/login')}
          />
        </View>
      ) : loading && videos.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color="#FFFFFF" />
        </View>
      ) : error && videos.length === 0 ? (
        <View style={styles.center}>
          <AppText variant="normalBody" style={[styles.centerText, styles.mutedWhiteText]}>
            {error}
          </AppText>
          <Button
            label={t('common.retry')}
            size="medium"
            fullWidth={false}
            onPress={() => loadFeed(tab, false)}
          />
        </View>
      ) : (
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
              <View style={{ height: 40 }}>
                <ActivityIndicator color="#FFFFFF" />
              </View>
            ) : null
          }
          renderItem={({ item, index }) => (
            <FeedItem
              video={item}
              height={pageHeight}
              active={index === activeIndex}
              shouldMountPlayer={Math.abs(index - activeIndex) <= 1}
              onToggleLike={() => onToggleLike(item)}
              onToggleDislike={() => onToggleDislike(item)}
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
              onToast={setToast}
            />
          )}
        />
      )}

      <Modal
        visible={commentsOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCommentsOpen(false)}>
        <Pressable
          style={[styles.backdrop, { backgroundColor: palette.backdrop }]}
          onPress={() => setCommentsOpen(false)}>
          <Pressable
            style={[styles.sheet, { backgroundColor: palette.prim }]}
            onPress={(e) => e.stopPropagation()}>
            <AppText variant="mediumHeader">
              {t('video.commentsTitle', { count: comments.length })}
            </AppText>
            {commentsLoading ? (
              <ActivityIndicator color={palette.header} />
            ) : comments.length === 0 ? (
              <AppText variant="normalBody" tone="body">
                {t('video.noComments')}
              </AppText>
            ) : (
              <FlatList
                data={comments}
                keyExtractor={(_, i) => `c-${i}`}
                style={styles.commentList}
                renderItem={({ item }) => {
                  const authorUuid = item.userUuid ? String(item.userUuid) : '';
                  const canAct = Boolean(authorUuid) && authorUuid !== myUuid && !isGuest;
                  const canReport = canAct && Boolean(item.id);
                  return (
                    <View style={styles.commentRow}>
                      <View style={styles.commentHeader}>
                        <AppText variant="smallBody">
                          @{item.username ?? t('common.unknown')}
                        </AppText>
                        {canAct ? (
                          <View style={styles.commentActions}>
                            {canReport ? (
                              <Pressable
                                onPress={() => {
                                  setCommentReportTarget(item);
                                  setCommentReportReason('');
                                }}
                                hitSlop={8}>
                                <AppText variant="smallBody" tone="body">
                                  {t('video.reportComment')}
                                </AppText>
                              </Pressable>
                            ) : null}
                            <Pressable
                              onPress={() => void blockCommentAuthor(item)}
                              disabled={commentBlockBusy === authorUuid}
                              hitSlop={8}>
                              <AppText
                                variant="smallBody"
                                tone="danger"
                                style={commentBlockBusy === authorUuid ? styles.commentBlockBusy : undefined}>
                                {t('video.blockCommentAuthor')}
                              </AppText>
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                      <AppText variant="normalBody" tone="body">
                        {item.content ?? ''}
                      </AppText>
                    </View>
                  );
                }}
              />
            )}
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
              <>
                <TextField
                  label={t('video.addCommentLabel')}
                  value={commentText}
                  onChangeText={setCommentText}
                  editable={!postingComment}
                  onSubmitEditing={submitComment}
                />
                <Button
                  label={t('common.send')}
                  size="medium"
                  loading={postingComment}
                  disabled={!commentText.trim()}
                  onPress={submitComment}
                />
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={Boolean(commentReportTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => !commentReportBusy && setCommentReportTarget(null)}>
        <Pressable
          style={[styles.backdrop, { backgroundColor: palette.backdrop }]}
          onPress={() => !commentReportBusy && setCommentReportTarget(null)}>
          <Pressable
            style={[styles.sheet, { backgroundColor: palette.prim }]}
            onPress={(e) => e.stopPropagation()}>
            <AppText variant="mediumHeader">
              {t('video.commentReportTitle', {
                username: commentReportTarget?.username ?? t('common.unknown'),
              })}
            </AppText>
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
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={reportOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setReportOpen(false)}>
        <Pressable
          style={[styles.backdrop, { backgroundColor: palette.backdrop }]}
          onPress={() => setReportOpen(false)}>
          <Pressable
            style={[styles.sheet, { backgroundColor: palette.prim }]}
            onPress={(e) => e.stopPropagation()}>
            <AppText variant="mediumHeader">{t('video.reportTitle')}</AppText>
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
              variant="outline"
              size="medium"
              onPress={() => setReportOpen(false)}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000',
  },
  tabs: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.four,
    paddingBottom: Spacing.two,
  },
  tabBtn: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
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
  whiteText: {
    color: '#FFFFFF',
  },
  mutedWhiteText: {
    color: 'rgba(255,255,255,0.75)',
  },
  toast: {
    position: 'absolute',
    top: 80,
    alignSelf: 'center',
    zIndex: 20,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    padding: Spacing.four,
    gap: Spacing.three,
    maxHeight: '70%',
  },
  commentList: {
    maxHeight: 260,
  },
  commentRow: {
    gap: Spacing.one,
    marginBottom: Spacing.three,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  commentActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  commentBlockBusy: {
    opacity: 0.5,
  },
  reportInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
});
