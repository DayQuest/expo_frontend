import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewToken,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { FeedItem } from '@/components/video/feed-item';
import { Palette, Radius, Spacing } from '@/constants/theme';
import { VideoService, type VideoComment } from '@/lib/api/video-service';
import type { FeedVideo } from '@/lib/models/video';

type FeedTab = 'foryou' | 'following';

const WINDOW_HEIGHT = Dimensions.get('window').height;

export default function VideoScreen() {
  const insets = useSafeAreaInsets();
  // Approximate bottom tab bar; native tabs vary by platform
  const pageHeight = WINDOW_HEIGHT - insets.top;

  const [tab, setTab] = useState<FeedTab>('foryou');
  const [videos, setVideos] = useState<FeedVideo[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<VideoComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportLoading, setReportLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const loadingMoreRef = useRef(false);
  const [feedTab, setFeedTab] = useState(tab);
  if (tab !== feedTab) {
    setFeedTab(tab);
    setActiveIndex(0);
    setVideos([]);
    setLoading(true);
    setError(null);
  }

  const loadFeed = useCallback(async (nextTab: FeedTab, append = false) => {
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
            ? 'No videos in For You right now.'
            : 'No videos from people you follow.',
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
      if (!append) setError('Could not load the video feed.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
      loadingMoreRef.current = false;
    }
  }, []);

  useEffect(() => {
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
              ? 'No videos in For You right now.'
              : 'No videos from people you follow.',
          );
        }
        setVideos(batch);
      } catch {
        if (!cancelled) setError('Could not load the video feed.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab]);

  const current = videos[activeIndex];

  const updateVideo = (uuid: string, updater: (video: FeedVideo) => FeedVideo) => {
    setVideos((prev) => prev.map((v) => (v.uuid === uuid ? updater(v) : v)));
  };

  const onToggleLike = async (video: FeedVideo) => {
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
      setToast('Vote failed. Try again.');
    }
  };

  const onToggleDislike = async (video: FeedVideo) => {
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
      setToast('Vote failed. Try again.');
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
    if (!current || !commentText.trim()) return;
    setPostingComment(true);
    try {
      const ok = await VideoService.postComment(current.uuid, commentText.trim());
      if (!ok) {
        setToast('Could not post comment.');
        return;
      }
      setCommentText('');
      setComments(await VideoService.getComments(current.uuid));
    } finally {
      setPostingComment(false);
    }
  };

  const submitReport = async () => {
    if (!current || !reportReason.trim()) return;
    setReportLoading(true);
    try {
      const ok = await VideoService.reportVideo(current.uuid, reportReason.trim());
      setReportOpen(false);
      setReportReason('');
      setToast(ok ? 'Video reported.' : 'Could not report video.');
    } finally {
      setReportLoading(false);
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
    <View style={styles.root}>
      <View style={[styles.tabs, { paddingTop: insets.top + Spacing.one }]}>
        <Pressable onPress={() => setTab('foryou')} style={styles.tabBtn}>
          <AppText variant="smallBody" tone={tab === 'foryou' ? 'header' : 'body'}>
            For You
          </AppText>
        </Pressable>
        <Pressable onPress={() => setTab('following')} style={styles.tabBtn}>
          <AppText variant="smallBody" tone={tab === 'following' ? 'header' : 'body'}>
            Following
          </AppText>
        </Pressable>
      </View>

      {toast ? (
        <Pressable style={styles.toast} onPress={() => setToast(null)}>
          <AppText variant="smallBody">{toast}</AppText>
        </Pressable>
      ) : null}

      {loading && videos.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={Palette.header} />
        </View>
      ) : error && videos.length === 0 ? (
        <View style={styles.center}>
          <AppText variant="normalBody" tone="body" style={styles.centerText}>
            {error}
          </AppText>
          <Button
            label="Retry"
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
                <ActivityIndicator color={Palette.header} />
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
        <Pressable style={styles.backdrop} onPress={() => setCommentsOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <AppText variant="mediumHeader">Comments ({comments.length})</AppText>
            {commentsLoading ? (
              <ActivityIndicator color={Palette.header} />
            ) : comments.length === 0 ? (
              <AppText variant="normalBody" tone="body">
                No comments yet.
              </AppText>
            ) : (
              <FlatList
                data={comments}
                keyExtractor={(_, i) => `c-${i}`}
                style={styles.commentList}
                renderItem={({ item }) => (
                  <View style={styles.commentRow}>
                    <AppText variant="smallBody">@{item.username ?? 'Unknown'}</AppText>
                    <AppText variant="normalBody" tone="body">
                      {item.content ?? ''}
                    </AppText>
                  </View>
                )}
              />
            )}
            <TextField
              label="Add a comment"
              value={commentText}
              onChangeText={setCommentText}
              editable={!postingComment}
              onSubmitEditing={submitComment}
            />
            <Button
              label="Send"
              size="medium"
              loading={postingComment}
              disabled={!commentText.trim()}
              onPress={submitComment}
            />
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={reportOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setReportOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setReportOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <AppText variant="mediumHeader">Report video</AppText>
            <TextField
              label="Reason"
              value={reportReason}
              onChangeText={setReportReason}
              editable={!reportLoading}
              multiline
              style={styles.reportInput}
            />
            <Button
              label="Submit report"
              variant="danger"
              loading={reportLoading}
              disabled={!reportReason.trim()}
              onPress={submitReport}
            />
            <Button
              label="Cancel"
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
  toast: {
    position: 'absolute',
    top: 80,
    alignSelf: 'center',
    zIndex: 20,
    backgroundColor: Palette.prim,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Palette.prim,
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
    gap: 4,
    marginBottom: Spacing.three,
  },
  reportInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
});
