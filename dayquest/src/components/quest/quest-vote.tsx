import { MaterialIcons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Palette, Radius, Spacing } from '@/constants/theme';
import { QuestService, type QuestInfo } from '@/lib/api/quest-service';

const PAGE_SIZE = 10;

export function QuestVote() {
  const [quests, setQuests] = useState<QuestInfo[]>([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyIndex, setBusyIndex] = useState<number | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [descriptionError, setDescriptionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const fetchPage = useCallback(async (nextPage: number, replace: boolean) => {
    const batch = await QuestService.listQuests(nextPage, PAGE_SIZE);
    if (batch === null) {
      setError('Could not load quest suggestions.');
      return;
    }
    setError(null);
    setHasMore(batch.length >= PAGE_SIZE);
    setPage(nextPage);
    setQuests((prev) => (replace ? batch : [...prev, ...batch]));
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await fetchPage(0, true);
      setLoading(false);
    })();
  }, [fetchPage]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchPage(0, true);
    setRefreshing(false);
  };

  const onLoadMore = async () => {
    if (!hasMore || loadingMore || loading) return;
    setLoadingMore(true);
    await fetchPage(page + 1, false);
    setLoadingMore(false);
  };

  const toggleLike = async (item: QuestInfo, index: number) => {
    if (!item.uuid || busyIndex !== null) return;
    setBusyIndex(index);
    try {
      const ok = item.liked
        ? await QuestService.unlikeQuest(item.uuid)
        : await QuestService.likeQuest(item.uuid);
      if (!ok) {
        setToast('Voting failed. Try again.');
        return;
      }
      setQuests((prev) => {
        const copy = [...prev];
        const q = { ...copy[index] };
        if (q.liked) {
          q.liked = false;
          q.likes = Math.max(0, (q.likes ?? 1) - 1);
        } else {
          if (q.disliked) {
            q.disliked = false;
            q.dislikes = Math.max(0, (q.dislikes ?? 1) - 1);
          }
          q.liked = true;
          q.likes = (q.likes ?? 0) + 1;
        }
        copy[index] = q;
        return copy;
      });
    } finally {
      setBusyIndex(null);
    }
  };

  const toggleDislike = async (item: QuestInfo, index: number) => {
    if (!item.uuid || busyIndex !== null) return;
    setBusyIndex(index);
    try {
      const ok = item.disliked
        ? await QuestService.undislikeQuest(item.uuid)
        : await QuestService.dislikeQuest(item.uuid);
      if (!ok) {
        setToast('Voting failed. Try again.');
        return;
      }
      setQuests((prev) => {
        const copy = [...prev];
        const q = { ...copy[index] };
        if (q.disliked) {
          q.disliked = false;
          q.dislikes = Math.max(0, (q.dislikes ?? 1) - 1);
        } else {
          if (q.liked) {
            q.liked = false;
            q.likes = Math.max(0, (q.likes ?? 1) - 1);
          }
          q.disliked = true;
          q.dislikes = (q.dislikes ?? 0) + 1;
        }
        copy[index] = q;
        return copy;
      });
    } finally {
      setBusyIndex(null);
    }
  };

  const onCreate = async () => {
    let invalid = false;
    if (!title.trim()) {
      setTitleError('Title is required');
      invalid = true;
    } else setTitleError(null);
    if (!description.trim()) {
      setDescriptionError('Description is required');
      invalid = true;
    } else setDescriptionError(null);
    if (invalid) return;

    setSubmitting(true);
    try {
      const ok = await QuestService.createQuest(title.trim(), description.trim());
      if (!ok) {
        setTitleError('Could not create quest');
        return;
      }
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      setToast('Quest suggestion published');
      await fetchPage(0, true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.headerPad}>
        {toast ? (
          <AppText variant="smallBody" style={styles.toast}>
            {toast}
          </AppText>
        ) : null}
        {error ? (
          <AppText variant="smallBody" style={styles.error}>
            {error}
          </AppText>
        ) : null}
      </View>

      {loading && quests.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={Palette.header} />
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
              tintColor={Palette.header}
              colors={[Palette.header]}
            />
          }
          onEndReached={onLoadMore}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator color={Palette.header} style={styles.footer} />
            ) : null
          }
          ListEmptyComponent={
            !loading ? (
              <AppText variant="normalBody" tone="body" style={styles.empty}>
                No quest suggestions yet. Add the first one.
              </AppText>
            ) : null
          }
          renderItem={({ item, index }) => (
            <View style={styles.card}>
              <AppText variant="mediumHeader">{item.title ?? 'Untitled'}</AppText>
              <AppText variant="normalBody" tone="body">
                {item.description ?? ''}
              </AppText>
              <View style={styles.voteRow}>
                <Pressable
                  style={styles.voteBtn}
                  disabled={busyIndex === index}
                  onPress={() => toggleLike(item, index)}>
                  <MaterialIcons
                    name={item.liked ? 'thumb-up' : 'thumb-up-off-alt'}
                    size={20}
                    color={item.liked ? Palette.header : Palette.body}
                  />
                  <AppText variant="smallBody" tone={item.liked ? 'header' : 'body'}>
                    {item.likes ?? 0}
                  </AppText>
                </Pressable>
                <Pressable
                  style={styles.voteBtn}
                  disabled={busyIndex === index}
                  onPress={() => toggleDislike(item, index)}>
                  <MaterialIcons
                    name={item.disliked ? 'thumb-down' : 'thumb-down-off-alt'}
                    size={20}
                    color={item.disliked ? Palette.header : Palette.body}
                  />
                  <AppText variant="smallBody" tone={item.disliked ? 'header' : 'body'}>
                    {item.dislikes ?? 0}
                  </AppText>
                </Pressable>
              </View>
            </View>
          )}
        />
      )}

      <View style={styles.fabWrap}>
        <Button
          label="New Quest"
          icon="add"
          size="medium"
          fullWidth={false}
          onPress={() => setCreateOpen(true)}
        />
      </View>

      <Modal
        visible={createOpen}
        transparent
        animationType="fade"
        onRequestClose={() => !submitting && setCreateOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => !submitting && setCreateOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <AppText variant="mediumHeader">Suggest a quest</AppText>
            <TextField
              label="Title"
              value={title}
              onChangeText={setTitle}
              error={titleError}
              editable={!submitting}
            />
            <TextField
              label="Description"
              value={description}
              onChangeText={setDescription}
              error={descriptionError}
              editable={!submitting}
              multiline
              style={styles.multiline}
            />
            <Button label="Publish" loading={submitting} onPress={onCreate} />
            <Button
              label="Cancel"
              variant="outline"
              size="medium"
              disabled={submitting}
              onPress={() => setCreateOpen(false)}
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
    paddingHorizontal: Spacing.four,
  },
  headerPad: {
    gap: Spacing.one,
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
    backgroundColor: Palette.prim,
    borderRadius: Radius.card,
    padding: Spacing.four,
    gap: Spacing.two,
  },
  voteRow: {
    flexDirection: 'row',
    gap: Spacing.four,
    marginTop: Spacing.two,
  },
  voteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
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
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Palette.prim,
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  multiline: {
    minHeight: 90,
    textAlignVertical: 'top',
  },
  error: {
    color: '#E57373',
    marginBottom: Spacing.two,
  },
  toast: {
    color: '#81C784',
    marginBottom: Spacing.two,
  },
});
