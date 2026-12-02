import { MaterialIcons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  QuestService,
  type QuestComment,
  type QuestInfo,
  type QuestSortBy,
} from '@/lib/api/quest-service';
import { useAuth } from '@/lib/auth/auth-context';
import { AuthService } from '@/lib/auth/auth-service';
import { useI18n } from '@/lib/i18n';

const PAGE_SIZE = 10;
const TITLE_MIN = 3;
const TITLE_MAX = 100;
const DESC_MIN = 10;
const DESC_MAX = 1000;

export function QuestVote() {
  const { isGuest, isLoggedIn, username: sessionUsername, requireAuth } = useAuth();
  const { palette } = useTheme();
  const { t } = useI18n();

  const [sortBy, setSortBy] = useState<QuestSortBy>('createdAt');
  const [quests, setQuests] = useState<QuestInfo[]>([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyIndex, setBusyIndex] = useState<number | null>(null);
  const [currentUserUuid, setCurrentUserUuid] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [descriptionError, setDescriptionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [detailQuest, setDetailQuest] = useState<QuestInfo | null>(null);
  const [comments, setComments] = useState<QuestComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    if (isGuest || !isLoggedIn) return;
    let active = true;
    (async () => {
      const uuid = await AuthService.getUserUUID();
      if (active) setCurrentUserUuid(uuid);
    })();
    return () => {
      active = false;
    };
  }, [isGuest, isLoggedIn]);

  const effectiveUserUuid = isGuest || !isLoggedIn ? null : currentUserUuid;

  const fetchPage = useCallback(
    async (nextPage: number, replace: boolean, nextSort: QuestSortBy = sortBy) => {
      const batch = await QuestService.listQuests(nextPage, PAGE_SIZE, nextSort, 'DESC');
      if (batch === null) {
        setError(t('questVote.loadError'));
        return;
      }
      setError(null);
      setHasMore(batch.length >= PAGE_SIZE);
      setPage(nextPage);
      setQuests((prev) => (replace ? batch : [...prev, ...batch]));
    },
    [sortBy, t],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      await fetchPage(0, true, sortBy);
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [fetchPage, sortBy]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchPage(0, true, sortBy);
    setRefreshing(false);
  };

  const onLoadMore = async () => {
    if (!hasMore || loadingMore || loading) return;
    setLoadingMore(true);
    await fetchPage(page + 1, false, sortBy);
    setLoadingMore(false);
  };

  const applyVoteUpdate = (uuid: string, mode: 'like' | 'dislike') => {
    const updater = (q: QuestInfo): QuestInfo => {
      if (q.uuid !== uuid) return q;
      const next = { ...q };
      if (mode === 'like') {
        if (next.liked) {
          next.liked = false;
          next.likes = Math.max(0, (next.likes ?? 1) - 1);
        } else {
          if (next.disliked) {
            next.disliked = false;
            next.dislikes = Math.max(0, (next.dislikes ?? 1) - 1);
          }
          next.liked = true;
          next.likes = (next.likes ?? 0) + 1;
        }
      } else {
        if (next.disliked) {
          next.disliked = false;
          next.dislikes = Math.max(0, (next.dislikes ?? 1) - 1);
        } else {
          if (next.liked) {
            next.liked = false;
            next.likes = Math.max(0, (next.likes ?? 1) - 1);
          }
          next.disliked = true;
          next.dislikes = (next.dislikes ?? 0) + 1;
        }
      }
      next.score = (next.likes ?? 0) - (next.dislikes ?? 0);
      return next;
    };

    setQuests((prev) => prev.map(updater));
    setDetailQuest((prev) => (prev ? updater(prev) : prev));
  };

  const toggleLike = async (item: QuestInfo, index: number) => {
    if (!requireAuth(t('guest.reasonVoteQuest'))) return;
    if (!item.uuid || busyIndex !== null) return;
    setBusyIndex(index);
    try {
      const ok = item.liked
        ? await QuestService.unlikeQuest(item.uuid)
        : await QuestService.likeQuest(item.uuid);
      if (!ok) {
        setToast(t('questVote.voteError'));
        return;
      }
      applyVoteUpdate(item.uuid, 'like');
    } finally {
      setBusyIndex(null);
    }
  };

  const toggleDislike = async (item: QuestInfo, index: number) => {
    if (!requireAuth(t('guest.reasonVoteQuest'))) return;
    if (!item.uuid || busyIndex !== null) return;
    setBusyIndex(index);
    try {
      const ok = item.disliked
        ? await QuestService.undislikeQuest(item.uuid)
        : await QuestService.dislikeQuest(item.uuid);
      if (!ok) {
        setToast(t('questVote.voteError'));
        return;
      }
      applyVoteUpdate(item.uuid, 'dislike');
    } finally {
      setBusyIndex(null);
    }
  };

  const onCreate = async () => {
    if (!requireAuth(t('guest.reasonCreateQuest'))) return;
    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    let invalid = false;

    if (!trimmedTitle) {
      setTitleError(t('questVote.titleRequired'));
      invalid = true;
    } else if (trimmedTitle.length < TITLE_MIN) {
      setTitleError(t('questVote.titleTooShort', { min: TITLE_MIN }));
      invalid = true;
    } else if (trimmedTitle.length > TITLE_MAX) {
      setTitleError(t('questVote.titleTooLong', { max: TITLE_MAX }));
      invalid = true;
    } else {
      setTitleError(null);
    }

    if (!trimmedDesc) {
      setDescriptionError(t('questVote.descriptionRequired'));
      invalid = true;
    } else if (trimmedDesc.length < DESC_MIN) {
      setDescriptionError(t('questVote.descriptionTooShort', { min: DESC_MIN }));
      invalid = true;
    } else if (trimmedDesc.length > DESC_MAX) {
      setDescriptionError(t('questVote.descriptionTooLong', { max: DESC_MAX }));
      invalid = true;
    } else {
      setDescriptionError(null);
    }

    if (invalid) return;

    setSubmitting(true);
    try {
      const ok = await QuestService.createQuest(trimmedTitle, trimmedDesc);
      if (!ok) {
        setTitleError(t('questVote.createError'));
        return;
      }
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      setToast(t('questVote.publishSuccess'));
      await fetchPage(0, true, sortBy);
    } finally {
      setSubmitting(false);
    }
  };

  const openDetail = async (quest: QuestInfo) => {
    setDetailQuest(quest);
    setCommentText('');
    setReportOpen(false);
    setReportReason('');
    setConfirmDelete(false);
    setComments([]);
    if (!quest.uuid) return;

    setCommentsLoading(true);
    try {
      setComments(await QuestService.getQuestComments(quest.uuid));
    } finally {
      setCommentsLoading(false);
    }
  };

  const closeDetail = () => {
    if (postingComment || reportBusy || deleteBusy) return;
    setDetailQuest(null);
    setReportOpen(false);
    setConfirmDelete(false);
  };

  const onPostComment = async () => {
    if (!requireAuth(t('guest.reasonComment'))) return;
    if (!detailQuest?.uuid || !commentText.trim() || postingComment) return;
    setPostingComment(true);
    try {
      const ok = await QuestService.postQuestComment(detailQuest.uuid, commentText.trim());
      if (!ok) {
        setToast(t('questVote.commentError'));
        return;
      }
      setCommentText('');
      setComments(await QuestService.getQuestComments(detailQuest.uuid));
    } finally {
      setPostingComment(false);
    }
  };

  const onReportQuest = async () => {
    if (!requireAuth(t('guest.reasonReportQuest'))) return;
    if (!detailQuest?.uuid || !reportReason.trim() || reportBusy) return;
    setReportBusy(true);
    try {
      const ok = await QuestService.reportQuest(detailQuest.uuid, reportReason.trim());
      setReportOpen(false);
      setReportReason('');
      setToast(ok ? t('quest.reportSuccess') : t('quest.reportError'));
    } finally {
      setReportBusy(false);
    }
  };

  const onDeleteQuest = async () => {
    if (!requireAuth(t('guest.reasonDeleteQuest'))) return;
    if (!detailQuest?.uuid || deleteBusy) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setDeleteBusy(true);
    try {
      const ok = await QuestService.deleteQuest(detailQuest.uuid);
      if (!ok) {
        setToast(t('questVote.deleteError'));
        return;
      }
      const deletedId = detailQuest.uuid;
      setConfirmDelete(false);
      setDetailQuest(null);
      setQuests((prev) => prev.filter((q) => q.uuid !== deletedId));
      setToast(t('questVote.deleteSuccess'));
    } finally {
      setDeleteBusy(false);
    }
  };

  const isDetailCreator = Boolean(
    detailQuest &&
      ((effectiveUserUuid && detailQuest.creatorUuid && effectiveUserUuid === detailQuest.creatorUuid) ||
        (sessionUsername &&
          detailQuest.creatorUsername &&
          sessionUsername.toLowerCase() === detailQuest.creatorUsername.toLowerCase())),
  );

  const detailIndex = detailQuest?.uuid
    ? quests.findIndex((q) => q.uuid === detailQuest.uuid)
    : -1;

  return (
    <View style={styles.root}>
      <View style={styles.headerPad}>
        <View style={[styles.sortTabs, { backgroundColor: palette.prim }]}>
          {(
            [
              { key: 'createdAt', label: t('questVote.sortNewest') },
              { key: 'score', label: t('questVote.sortScore') },
              { key: 'likes', label: t('questVote.sortLikes') },
            ] as const
          ).map((item) => {
            const active = sortBy === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => {
                  if (sortBy !== item.key) setSortBy(item.key);
                }}
                style={[styles.sortTab, active && { backgroundColor: palette.scnd }]}>
                <AppText variant="smallBody" tone={active ? 'header' : 'body'}>
                  {item.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {toast ? (
          <AppText variant="smallBody" tone="success" style={styles.feedbackText}>
            {toast}
          </AppText>
        ) : null}
        {error ? (
          <AppText variant="smallBody" tone="danger" style={styles.feedbackText}>
            {error}
          </AppText>
        ) : null}
      </View>

      {loading && quests.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={palette.header} />
        </View>
      ) : (
        <FlatList
          data={quests}
          keyExtractor={(item, index) => item.uuid ?? `quest-${index}`}
          contentContainerStyle={styles.list}
          style={styles.listFlex}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={palette.header}
              colors={[palette.header]}
            />
          }
          onEndReached={onLoadMore}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator color={palette.header} style={styles.footer} />
            ) : null
          }
          ListEmptyComponent={
            !loading ? (
              <AppText variant="normalBody" tone="body" style={styles.empty}>
                {t('questVote.empty')}
              </AppText>
            ) : null
          }
          renderItem={({ item, index }) => {
            const netScore = item.score ?? (item.likes ?? 0) - (item.dislikes ?? 0);
            return (
              <Pressable
                style={[styles.card, { backgroundColor: palette.prim }]}
                onPress={() => void openDetail(item)}>
                <View style={styles.cardTop}>
                  <View style={styles.cardTitleWrap}>
                    <AppText variant="mediumHeader">{item.title ?? t('questVote.untitled')}</AppText>
                    {item.creatorUsername ? (
                      <AppText variant="smallBody" tone="body">
                        {t('questVote.createdBy', { username: item.creatorUsername })}
                      </AppText>
                    ) : null}
                  </View>
                  <MaterialIcons name="chevron-right" size={20} color={palette.body} />
                </View>

                <AppText variant="normalBody" tone="body" numberOfLines={3}>
                  {item.description ?? ''}
                </AppText>

                <View style={styles.voteRow}>
                  <Pressable
                    style={styles.voteBtn}
                    disabled={busyIndex === index}
                    onPress={(e) => {
                      e.stopPropagation();
                      void toggleLike(item, index);
                    }}>
                    <MaterialIcons
                      name={item.liked ? 'thumb-up' : 'thumb-up-off-alt'}
                      size={20}
                      color={item.liked ? palette.header : palette.body}
                    />
                    <AppText variant="smallBody" tone={item.liked ? 'header' : 'body'}>
                      {item.likes ?? 0}
                    </AppText>
                  </Pressable>
                  <Pressable
                    style={styles.voteBtn}
                    disabled={busyIndex === index}
                    onPress={(e) => {
                      e.stopPropagation();
                      void toggleDislike(item, index);
                    }}>
                    <MaterialIcons
                      name={item.disliked ? 'thumb-down' : 'thumb-down-off-alt'}
                      size={20}
                      color={item.disliked ? palette.header : palette.body}
                    />
                    <AppText variant="smallBody" tone={item.disliked ? 'header' : 'body'}>
                      {item.dislikes ?? 0}
                    </AppText>
                  </Pressable>
                  <AppText variant="smallBody" tone="body" style={styles.scoreLabel}>
                    {netScore >= 0 ? `+${netScore}` : String(netScore)}
                  </AppText>
                </View>
              </Pressable>
            );
          }}
        />
      )}

      <View style={styles.fabWrap}>
        <Button
          label={t('questVote.newQuest')}
          icon="add"
          size="medium"
          fullWidth={false}
          onPress={() => {
            if (!requireAuth(t('guest.reasonCreateQuest'))) return;
            setCreateOpen(true);
          }}
        />
      </View>

      <Modal
        visible={createOpen}
        transparent
        animationType="fade"
        onRequestClose={() => !submitting && setCreateOpen(false)}>
        <Pressable
          style={[styles.backdrop, { backgroundColor: palette.backdrop }]}
          onPress={() => !submitting && setCreateOpen(false)}>
          <Pressable
            style={[styles.sheet, { backgroundColor: palette.prim }]}
            onPress={(e) => e.stopPropagation()}>
            <AppText variant="mediumHeader">{t('questVote.suggestTitle')}</AppText>
            <TextField
              label={t('questVote.titleLabel')}
              value={title}
              maxLength={TITLE_MAX}
              onChangeText={setTitle}
              error={titleError}
              editable={!submitting}
            />
            <AppText variant="smallBody" tone="body" style={styles.charCounter}>
              {t('questVote.charCount', { count: title.trim().length, max: TITLE_MAX })}
            </AppText>
            <TextField
              label={t('questVote.descriptionLabel')}
              value={description}
              maxLength={DESC_MAX}
              onChangeText={setDescription}
              error={descriptionError}
              editable={!submitting}
              multiline
              style={styles.multiline}
            />
            <AppText variant="smallBody" tone="body" style={styles.charCounter}>
              {t('questVote.charCount', { count: description.trim().length, max: DESC_MAX })}
            </AppText>
            <Button label={t('questVote.publish')} loading={submitting} onPress={onCreate} />
            <Button
              label={t('common.cancel')}
              variant="outline"
              size="medium"
              disabled={submitting}
              onPress={() => setCreateOpen(false)}
            />
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={detailQuest !== null}
        transparent
        animationType="slide"
        onRequestClose={closeDetail}>
        <Pressable
          style={[styles.backdrop, { backgroundColor: palette.backdrop }]}
          onPress={closeDetail}>
          <Pressable
            style={[styles.sheet, styles.detailSheet, { backgroundColor: palette.prim }]}
            onPress={(e) => e.stopPropagation()}>
            {detailQuest ? (
              <ScrollView contentContainerStyle={styles.detailScroll}>
                <AppText variant="smallBody" tone="body">
                  {t('questVote.detailTitle')}
                </AppText>
                <AppText variant="largeHeader">
                  {detailQuest.title ?? t('questVote.untitled')}
                </AppText>
                {detailQuest.creatorUsername ? (
                  <AppText variant="smallBody" tone="body">
                    {t('questVote.createdBy', { username: detailQuest.creatorUsername })}
                  </AppText>
                ) : null}
                <AppText variant="normalBody" tone="body">
                  {detailQuest.description ?? ''}
                </AppText>

                <View style={styles.voteRow}>
                  <Pressable
                    style={styles.voteBtn}
                    disabled={busyIndex !== null}
                    onPress={() => void toggleLike(detailQuest, Math.max(detailIndex, 0))}>
                    <MaterialIcons
                      name={detailQuest.liked ? 'thumb-up' : 'thumb-up-off-alt'}
                      size={22}
                      color={detailQuest.liked ? palette.header : palette.body}
                    />
                    <AppText variant="normalBody" tone={detailQuest.liked ? 'header' : 'body'}>
                      {detailQuest.likes ?? 0}
                    </AppText>
                  </Pressable>
                  <Pressable
                    style={styles.voteBtn}
                    disabled={busyIndex !== null}
                    onPress={() => void toggleDislike(detailQuest, Math.max(detailIndex, 0))}>
                    <MaterialIcons
                      name={detailQuest.disliked ? 'thumb-down' : 'thumb-down-off-alt'}
                      size={22}
                      color={detailQuest.disliked ? palette.header : palette.body}
                    />
                    <AppText variant="normalBody" tone={detailQuest.disliked ? 'header' : 'body'}>
                      {detailQuest.dislikes ?? 0}
                    </AppText>
                  </Pressable>
                </View>

                <View style={styles.detailActions}>
                  <Button
                    label={t('questVote.reportQuest')}
                    variant="outline"
                    size="small"
                    fullWidth={false}
                    onPress={() => {
                      if (!requireAuth(t('guest.reasonReportQuest'))) return;
                      setReportOpen((v) => !v);
                    }}
                  />
                  {isDetailCreator ? (
                    <Button
                      label={confirmDelete ? t('questVote.deleteConfirm') : t('questVote.deleteQuest')}
                      variant="danger"
                      size="small"
                      fullWidth={false}
                      loading={deleteBusy}
                      onPress={onDeleteQuest}
                    />
                  ) : null}
                </View>

                {reportOpen ? (
                  <View style={[styles.reportBox, { backgroundColor: palette.scnd }]}>
                    <TextField
                      label={t('quest.reportReasonLabel')}
                      value={reportReason}
                      onChangeText={setReportReason}
                      editable={!reportBusy}
                      multiline
                    />
                    <Button
                      label={t('quest.submitReport')}
                      variant="danger"
                      size="small"
                      loading={reportBusy}
                      disabled={!reportReason.trim()}
                      onPress={onReportQuest}
                    />
                  </View>
                ) : null}

                <AppText variant="mediumHeader" style={styles.commentsHeader}>
                  {t('questVote.commentsTitle', { count: comments.length })}
                </AppText>

                {commentsLoading ? (
                  <ActivityIndicator color={palette.header} />
                ) : comments.length === 0 ? (
                  <AppText variant="smallBody" tone="body">
                    {t('questVote.noComments')}
                  </AppText>
                ) : (
                  comments.map((comment, idx) => (
                    <View
                      key={comment.id ?? `qc-${idx}`}
                      style={[styles.commentRow, { backgroundColor: palette.scnd }]}>
                      <AppText variant="smallBody">
                        @{comment.username ?? t('common.unknown')}
                      </AppText>
                      <AppText variant="normalBody" tone="body">
                        {comment.content ?? ''}
                      </AppText>
                    </View>
                  ))
                )}

                {isGuest ? (
                  <Button
                    label={t('guest.reasonComment')}
                    variant="outline"
                    size="medium"
                    onPress={() => {
                      closeDetail();
                      requireAuth(t('guest.reasonComment'));
                    }}
                  />
                ) : (
                  <>
                    <TextField
                      label={t('questVote.addCommentLabel')}
                      value={commentText}
                      onChangeText={setCommentText}
                      editable={!postingComment}
                      onSubmitEditing={onPostComment}
                    />
                    <Button
                      label={t('common.send')}
                      size="medium"
                      loading={postingComment}
                      disabled={!commentText.trim()}
                      onPress={onPostComment}
                    />
                  </>
                )}

                <Button
                  label={t('common.close')}
                  variant="subtle"
                  size="medium"
                  disabled={postingComment || reportBusy || deleteBusy}
                  onPress={closeDetail}
                />
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: Spacing.four,
  },
  headerPad: {
    gap: Spacing.two,
    paddingTop: Spacing.two,
  },
  sortTabs: {
    flexDirection: 'row',
    borderRadius: Radius.pill,
    padding: Spacing.one,
    gap: Spacing.one,
  },
  sortTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
  listFlex: {
    flex: 1,
  },
  list: {
    gap: Spacing.three,
    paddingBottom: 100,
    paddingTop: Spacing.two,
  },
  card: {
    borderRadius: Radius.card,
    padding: Spacing.four,
    gap: Spacing.two,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  cardTitleWrap: {
    flex: 1,
    gap: Spacing.one,
  },
  voteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
    marginTop: Spacing.two,
  },
  voteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  scoreLabel: {
    marginLeft: 'auto',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    textAlign: 'center',
    marginTop: Spacing.five,
  },
  footer: {
    marginVertical: Spacing.three,
  },
  fabWrap: {
    position: 'absolute',
    right: 0,
    bottom: Spacing.three,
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
  },
  detailSheet: {
    maxHeight: '85%',
  },
  detailScroll: {
    gap: Spacing.three,
  },
  detailActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  reportBox: {
    borderRadius: Radius.card,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  commentsHeader: {
    marginTop: Spacing.two,
  },
  commentRow: {
    borderRadius: Radius.field,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  multiline: {
    minHeight: 90,
    textAlignVertical: 'top',
  },
  charCounter: {
    alignSelf: 'flex-end',
    marginTop: -Spacing.two,
  },
  feedbackText: {
    marginBottom: Spacing.one,
  },
});
