import { MaterialIcons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useRefreshControl } from '@/components/ui/refresh';
import { SegmentedControl } from '@/components/ui/segmented-control';
import {
  EMPTY_REPORT,
  isReportReady,
  ReportReasonPicker,
  reportReasonText,
  type ReportDraft,
} from '@/components/ui/report-reason-picker';
import { Sheet } from '@/components/ui/sheet';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/state-view';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toast';
import { Touchable } from '@/components/ui/touchable';
import { toggleA11y } from '@/components/video/feed-item';
import { IconSize, MinTouch, Radius, Spacing } from '@/constants/theme';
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

type VoteKind = 'like' | 'dislike';

/** Apply a like/dislike toggle to a quest's counters (pure; used optimistically). */
export function applyQuestVote(q: QuestInfo, mode: VoteKind): QuestInfo {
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
  } else if (next.disliked) {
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
  next.score = (next.likes ?? 0) - (next.dislikes ?? 0);
  return next;
}

function VoteButton({
  kind,
  active,
  count,
  disabled,
  onPress,
}: {
  kind: VoteKind;
  active: boolean;
  count: number;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  const { t } = useI18n();
  const icon =
    kind === 'like'
      ? active
        ? 'thumb-up'
        : 'thumb-up-off-alt'
      : active
        ? 'thumb-down'
        : 'thumb-down-off-alt';
  const label =
    kind === 'like'
      ? t(count === 1 ? 'video.a11yUpvote_one' : 'video.a11yUpvote', { count })
      : t(count === 1 ? 'video.a11yDownvote_one' : 'video.a11yDownvote', { count });
  return (
    <Touchable
      haptic="light"
      disabled={disabled}
      accessibilityLabel={label}
      {...toggleA11y(active)}
      onPress={(e) => {
        e.stopPropagation();
        onPress();
      }}
      style={[
        styles.voteBtn,
        {
          backgroundColor: active ? palette.scnd : 'transparent',
          borderColor: active ? palette.borderStrong : palette.border,
        },
      ]}>
      <MaterialIcons name={icon} size={IconSize.md} color={active ? palette.header : palette.body} />
      <AppText variant="normalBody" tone={active ? 'header' : 'body'}>
        {count}
      </AppText>
    </Touchable>
  );
}

function QuestCardSkeleton() {
  return (
    <Card>
      <Skeleton width="60%" height={20} />
      <Skeleton width="30%" height={12} />
      <Skeleton width="100%" height={14} />
      <Skeleton width="85%" height={14} />
      <View style={styles.voteRow}>
        <Skeleton width={72} height={36} radius={Radius.pill} />
        <Skeleton width={72} height={36} radius={Radius.pill} />
      </View>
    </Card>
  );
}

export function QuestVote() {
  const { isGuest, isLoggedIn, username: sessionUsername, requireAuth } = useAuth();
  const { palette } = useTheme();
  const { t } = useI18n();
  const toast = useToast();

  const [sortBy, setSortBy] = useState<QuestSortBy>('createdAt');
  const [quests, setQuests] = useState<QuestInfo[]>([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busyUuid, setBusyUuid] = useState<string | null>(null);
  const [currentUserUuid, setCurrentUserUuid] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [descriptionError, setDescriptionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [detailQuest, setDetailQuest] = useState<QuestInfo | null>(null);
  const [comments, setComments] = useState<QuestComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsFailed, setCommentsFailed] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportDraft>(EMPTY_REPORT);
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

  /** Returns false when the request failed. */
  const fetchPage = useCallback(
    async (nextPage: number, replace: boolean, nextSort: QuestSortBy): Promise<boolean> => {
      const batch = await QuestService.listQuests(nextPage, PAGE_SIZE, nextSort, 'DESC');
      if (batch === null) return false;
      setLoadFailed(false);
      setHasMore(batch.length >= PAGE_SIZE);
      setPage(nextPage);
      setQuests((prev) => (replace ? batch : [...prev, ...batch]));
      return true;
    },
    [],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      const ok = await fetchPage(0, true, sortBy);
      if (!active) return;
      if (!ok) setLoadFailed(true);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [fetchPage, sortBy]);

  const retry = async () => {
    setLoading(true);
    setLoadFailed(false);
    const ok = await fetchPage(0, true, sortBy);
    if (!ok) setLoadFailed(true);
    setLoading(false);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    const ok = await fetchPage(0, true, sortBy);
    if (!ok) {
      // Keep the list we have; say the refresh failed.
      if (quests.length === 0) setLoadFailed(true);
      else toast.error(t('questVote.loadError'));
    }
    setRefreshing(false);
  };

  const refreshControl = useRefreshControl(refreshing, onRefresh);

  const onLoadMore = async () => {
    if (!hasMore || loadingMore || loading || loadFailed) return;
    setLoadingMore(true);
    await fetchPage(page + 1, false, sortBy);
    setLoadingMore(false);
  };

  const updateQuest = (uuid: string, updater: (q: QuestInfo) => QuestInfo) => {
    setQuests((prev) => prev.map((q) => (q.uuid === uuid ? updater(q) : q)));
    setDetailQuest((prev) => (prev && prev.uuid === uuid ? updater(prev) : prev));
  };

  const vote = async (item: QuestInfo, kind: VoteKind) => {
    if (!requireAuth(t('guest.reasonVoteQuest'))) return;
    if (!item.uuid || busyUuid) return;
    const uuid = item.uuid;
    const before = item;
    // Optimistic: flip immediately, roll back if the server says no.
    updateQuest(uuid, (q) => applyQuestVote(q, kind));
    setBusyUuid(uuid);
    try {
      const ok =
        kind === 'like'
          ? item.liked
            ? await QuestService.unlikeQuest(uuid)
            : await QuestService.likeQuest(uuid)
          : item.disliked
            ? await QuestService.undislikeQuest(uuid)
            : await QuestService.dislikeQuest(uuid);
      if (!ok) {
        updateQuest(uuid, () => before);
        toast.error(t('questVote.voteError'));
      }
    } finally {
      setBusyUuid(null);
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
        toast.error(t('questVote.createError'));
        return;
      }
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      toast.success(t('questVote.publishSuccess'));
      await fetchPage(0, true, sortBy);
    } finally {
      setSubmitting(false);
    }
  };

  const loadComments = async (questUuid: string) => {
    setCommentsLoading(true);
    setCommentsFailed(false);
    try {
      const list = await QuestService.getQuestComments(questUuid);
      if (list === null) setCommentsFailed(true);
      else setComments(list);
    } finally {
      setCommentsLoading(false);
    }
  };

  const openDetail = (quest: QuestInfo) => {
    setDetailQuest(quest);
    setCommentText('');
    setReportOpen(false);
    setReportReason(EMPTY_REPORT);
    setConfirmDelete(false);
    setComments([]);
    setCommentsFailed(false);
    if (quest.uuid) void loadComments(quest.uuid);
  };

  const detailBusy = postingComment || reportBusy || deleteBusy;

  const closeDetail = () => {
    if (detailBusy) return;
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
        toast.error(t('questVote.commentError'));
        return;
      }
      setCommentText('');
      await loadComments(detailQuest.uuid);
    } finally {
      setPostingComment(false);
    }
  };

  const onReportQuest = async () => {
    if (!requireAuth(t('guest.reasonReportQuest'))) return;
    if (!detailQuest?.uuid || !isReportReady(reportReason) || reportBusy) return;
    setReportBusy(true);
    try {
      const ok = await QuestService.reportQuest(detailQuest.uuid, reportReasonText(reportReason));
      if (ok) {
        setReportOpen(false);
        setReportReason(EMPTY_REPORT);
        toast.success(t('quest.reportSuccess'));
      } else {
        toast.error(t('quest.reportError'));
      }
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
        toast.error(t('questVote.deleteError'));
        return;
      }
      const deletedId = detailQuest.uuid;
      setConfirmDelete(false);
      setDetailQuest(null);
      setQuests((prev) => prev.filter((q) => q.uuid !== deletedId));
      toast.success(t('questVote.deleteSuccess'));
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

  const renderListEmpty = () => {
    if (loading) {
      return (
        <View style={styles.skeletons}>
          <QuestCardSkeleton />
          <QuestCardSkeleton />
        </View>
      );
    }
    if (loadFailed) {
      return <ErrorState message={t('questVote.loadError')} retrying={loading} onRetry={retry} />;
    }
    return (
      <EmptyState
        icon="lightbulb-outline"
        title={t('questVote.empty')}
        action={{
          label: t('questVote.newQuest'),
          onPress: () => {
            if (!requireAuth(t('guest.reasonCreateQuest'))) return;
            setCreateOpen(true);
          },
        }}
      />
    );
  };

  const renderComments = () => {
    if (commentsLoading && comments.length === 0) {
      return (
        <View style={styles.skeletons}>
          <Skeleton height={56} />
          <Skeleton height={56} />
        </View>
      );
    }
    if (commentsFailed) {
      return (
        <ErrorState
          compact
          retrying={commentsLoading}
          onRetry={() => detailQuest?.uuid && loadComments(detailQuest.uuid)}
        />
      );
    }
    if (comments.length === 0) {
      return <EmptyState compact icon="chat-bubble-outline" title={t('questVote.noComments')} />;
    }
    return comments.map((comment, idx) => (
      <View
        key={comment.id ?? `qc-${idx}`}
        style={[styles.commentRow, { backgroundColor: palette.scnd }]}>
        <AppText variant="smallBody">@{comment.username ?? t('common.unknown')}</AppText>
        <AppText variant="normalBody" tone="body">
          {comment.content ?? ''}
        </AppText>
      </View>
    ));
  };

  return (
    <View style={styles.root}>
      <View style={styles.headerRow}>
        <SegmentedControl
          style={styles.sort}
          value={sortBy}
          onChange={setSortBy}
          options={[
            { key: 'createdAt', label: t('questVote.sortNewest') },
            { key: 'score', label: t('questVote.sortScore') },
            { key: 'likes', label: t('questVote.sortLikes') },
          ]}
        />
      </View>

      <FlatList
        data={loading || loadFailed ? [] : quests}
        keyExtractor={(item, index) => item.uuid ?? `quest-${index}`}
        contentContainerStyle={styles.list}
        style={styles.listFlex}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
        onEndReached={onLoadMore}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          loadingMore ? <ActivityIndicator color={palette.header} style={styles.footer} /> : null
        }
        ListEmptyComponent={renderListEmpty()}
        renderItem={({ item }) => {
          const netScore = item.score ?? (item.likes ?? 0) - (item.dislikes ?? 0);
          return (
            <Card
              onPress={() => openDetail(item)}
              accessibilityLabel={`${item.title ?? t('questVote.untitled')}. ${t('questVote.viewDetails')}`}>
              <View style={styles.cardTop}>
                <View style={styles.cardTitleWrap}>
                  <AppText variant="mediumHeader">{item.title ?? t('questVote.untitled')}</AppText>
                  {item.creatorUsername ? (
                    <AppText variant="smallBody" tone="body">
                      {t('questVote.createdBy', { username: item.creatorUsername })}
                    </AppText>
                  ) : null}
                </View>
                <MaterialIcons name="chevron-right" size={IconSize.lg} color={palette.body} />
              </View>

              <AppText variant="normalBody" tone="body" numberOfLines={3}>
                {item.description ?? ''}
              </AppText>

              <View style={styles.voteRow}>
                <VoteButton
                  kind="like"
                  active={Boolean(item.liked)}
                  count={item.likes ?? 0}
                  disabled={busyUuid === item.uuid}
                  onPress={() => vote(item, 'like')}
                />
                <VoteButton
                  kind="dislike"
                  active={Boolean(item.disliked)}
                  count={item.dislikes ?? 0}
                  disabled={busyUuid === item.uuid}
                  onPress={() => vote(item, 'dislike')}
                />
                <AppText variant="bigBody" tone="body" style={styles.scoreLabel}>
                  {netScore >= 0 ? `+${netScore}` : String(netScore)}
                </AppText>
              </View>
            </Card>
          );
        }}
      />

      <View style={styles.fabWrap} pointerEvents="box-none">
        <Button
          label={t('questVote.newQuest')}
          icon="add"
          size="medium"
          fullWidth={false}
          style={styles.fab}
          onPress={() => {
            if (!requireAuth(t('guest.reasonCreateQuest'))) return;
            setCreateOpen(true);
          }}
        />
      </View>

      <Sheet
        visible={createOpen}
        onClose={() => !submitting && setCreateOpen(false)}
        dismissible={!submitting}
        title={t('questVote.suggestTitle')}>
        <View>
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
        </View>
        <View>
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
        </View>
        <Button label={t('questVote.publish')} loading={submitting} onPress={onCreate} />
        <Button
          label={t('common.cancel')}
          variant="subtle"
          size="medium"
          disabled={submitting}
          onPress={() => setCreateOpen(false)}
        />
      </Sheet>

      <Sheet visible={detailQuest !== null} onClose={closeDetail} dismissible={!detailBusy}>
        {detailQuest ? (
          <>
            <View style={styles.detailHead}>
              <AppText variant="smallBody" tone="body">
                {t('questVote.detailTitle')}
              </AppText>
              <AppText variant="largeHeader" accessibilityRole="header">
                {detailQuest.title ?? t('questVote.untitled')}
              </AppText>
              {detailQuest.creatorUsername ? (
                <AppText variant="smallBody" tone="body">
                  {t('questVote.createdBy', { username: detailQuest.creatorUsername })}
                </AppText>
              ) : null}
            </View>
            <AppText variant="normalBody" tone="body">
              {detailQuest.description ?? ''}
            </AppText>

            <View style={styles.voteRow}>
              <VoteButton
                kind="like"
                active={Boolean(detailQuest.liked)}
                count={detailQuest.likes ?? 0}
                disabled={busyUuid !== null}
                onPress={() => vote(detailQuest, 'like')}
              />
              <VoteButton
                kind="dislike"
                active={Boolean(detailQuest.disliked)}
                count={detailQuest.dislikes ?? 0}
                disabled={busyUuid !== null}
                onPress={() => vote(detailQuest, 'dislike')}
              />
            </View>

            <View style={styles.detailActions}>
              <Button
                label={t('questVote.reportQuest')}
                icon="flag"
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
                  icon="delete-outline"
                  variant={confirmDelete ? 'danger' : 'outline'}
                  size="small"
                  fullWidth={false}
                  loading={deleteBusy}
                  onPress={onDeleteQuest}
                />
              ) : null}
            </View>

            {reportOpen ? (
              <Card padding={Spacing.three} style={{ backgroundColor: palette.scnd }}>
                <ReportReasonPicker
                  value={reportReason}
                  onChange={setReportReason}
                  disabled={reportBusy}
                />
                <Button
                  label={t('quest.submitReport')}
                  variant="danger"
                  size="small"
                  loading={reportBusy}
                  disabled={!isReportReady(reportReason)}
                  onPress={onReportQuest}
                />
              </Card>
            ) : null}

            <AppText variant="mediumHeader" style={styles.commentsHeader}>
              {t('questVote.commentsTitle', { count: comments.length })}
            </AppText>
            {renderComments()}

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
              <View style={styles.composer}>
                <TextField
                  placeholder={t('questVote.addCommentLabel')}
                  accessibilityLabel={t('questVote.addCommentLabel')}
                  value={commentText}
                  onChangeText={setCommentText}
                  editable={!postingComment}
                  onSubmitEditing={onPostComment}
                  returnKeyType="send"
                  containerStyle={styles.composerField}
                />
                <Button
                  label={t('common.send')}
                  icon="send"
                  size="medium"
                  fullWidth={false}
                  loading={postingComment}
                  disabled={!commentText.trim()}
                  onPress={onPostComment}
                />
              </View>
            )}

            <Button
              label={t('common.close')}
              variant="subtle"
              size="medium"
              disabled={detailBusy}
              onPress={closeDetail}
            />
          </>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: Spacing.four,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingTop: Spacing.two,
  },
  sort: {
    flex: 1,
  },
  listFlex: {
    flex: 1,
  },
  list: {
    flexGrow: 1,
    gap: Spacing.three,
    // Room for the floating "New quest" button.
    paddingBottom: MinTouch + Spacing.six,
    paddingTop: Spacing.three,
  },
  skeletons: {
    gap: Spacing.three,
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
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  voteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: MinTouch - Spacing.one,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  scoreLabel: {
    marginLeft: 'auto',
  },
  footer: {
    marginVertical: Spacing.three,
  },
  fabWrap: {
    position: 'absolute',
    right: Spacing.four,
    bottom: Spacing.three,
  },
  fab: {
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  detailHead: {
    gap: Spacing.one,
  },
  detailActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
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
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  composerField: {
    flex: 1,
  },
  multiline: {
    minHeight: 90,
    textAlignVertical: 'top',
  },
  charCounter: {
    alignSelf: 'flex-end',
    marginTop: Spacing.one,
  },
});
