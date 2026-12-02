import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ListRow } from '@/components/ui/list-row';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ui/state-view';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toast';
import { Spacing } from '@/constants/theme';
import {
  GROUP_QUEST_TITLE_MAX,
  GROUP_QUEST_TITLE_MIN,
  GroupService,
  type GroupQuest,
  type GroupRole,
} from '@/lib/api/group-service';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import { firstParam } from '@/lib/route-params';

/** A group's quest pool: every member adds quests, one is drawn for everyone each day. */
export default function GroupPoolScreen() {
  const { t } = useI18n();
  const toast = useToast();
  const { username: myUsername } = useAuth();
  const id = firstParam(useLocalSearchParams<{ id?: string }>().id);

  const [quests, setQuests] = useState<GroupQuest[] | null>(null);
  const [myRole, setMyRole] = useState<GroupRole | null>(null);
  const [failed, setFailed] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const fetchPool = useCallback(async () => {
    const [pool, groups] = await Promise.all([GroupService.pool(id), GroupService.listMine()]);
    return { pool, role: groups?.find((g) => g.id === id)?.myRole ?? null };
  }, [id]);

  const load = useCallback(async () => {
    const { pool, role } = await fetchPool();
    setFailed(pool === null);
    if (pool) setQuests(pool);
    setMyRole(role);
  }, [fetchPool]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    fetchPool().then(({ pool, role }) => {
      if (!active) return;
      setFailed(pool === null);
      if (pool) setQuests(pool);
      setMyRole(role);
    });
    return () => {
      active = false;
    };
  }, [id, fetchPool]);

  const onAdd = async () => {
    const trimmed = title.trim();
    if (trimmed.length < GROUP_QUEST_TITLE_MIN || trimmed.length > GROUP_QUEST_TITLE_MAX) {
      setTitleError(t('groups.questTitleInvalid'));
      return;
    }
    setSaving(true);
    try {
      const added = await GroupService.addQuest(id, trimmed, description);
      if (!added) {
        toast.error(t('groups.actionError'));
        return;
      }
      toast.success(t('groups.questAdded'));
      setTitle('');
      setDescription('');
      setQuests((prev) => [added, ...(prev ?? [])]);
    } finally {
      setSaving(false);
    }
  };

  const onRemove = async (quest: GroupQuest) => {
    if (confirmId !== quest.uuid) {
      setConfirmId(quest.uuid);
      return;
    }
    setBusyId(quest.uuid);
    try {
      if (!(await GroupService.removeQuest(id, quest.uuid))) {
        toast.error(t('groups.actionError'));
        return;
      }
      toast.success(t('groups.questRemoved'));
      setQuests((prev) => (prev ?? []).filter((q) => q.uuid !== quest.uuid));
      setConfirmId(null);
    } finally {
      setBusyId(null);
    }
  };

  const canRemove = (quest: GroupQuest) =>
    myRole === 'OWNER' ||
    (Boolean(quest.creatorUsername) && quest.creatorUsername?.toLowerCase() === (myUsername ?? '').toLowerCase());

  let list: React.ReactNode;
  if (failed) {
    list = <ErrorState onRetry={load} />;
  } else if (quests === null) {
    list = <SkeletonList rows={4} />;
  } else if (quests.length === 0) {
    list = <EmptyState compact icon="casino" title={t('groups.poolEmpty')} />;
  } else {
    list = quests.map((quest) => (
      <ListRow
        key={quest.uuid}
        title={quest.title}
        subtitle={
          [quest.description, quest.creatorUsername ? t('groups.addedBy', { username: quest.creatorUsername }) : null]
            .filter(Boolean)
            .join(' · ') || undefined
        }
        chevron={false}
        trailing={
          canRemove(quest) ? (
            <Button
              label={confirmId === quest.uuid ? t('friends.removeConfirm') : t('common.remove')}
              variant={confirmId === quest.uuid ? 'danger' : 'subtle'}
              size="small"
              fullWidth={false}
              loading={busyId === quest.uuid}
              onPress={() => onRemove(quest)}
            />
          ) : undefined
        }
      />
    ));
  }

  return (
    <Screen scroll contentStyle={styles.screen}>
      <ScreenHeader title={t('groups.poolTitle')} />
      <Card style={styles.form}>
        <TextField
          label={t('groups.questTitleLabel')}
          placeholder={t('groups.questTitlePlaceholder')}
          value={title}
          maxLength={GROUP_QUEST_TITLE_MAX}
          error={titleError}
          onChangeText={(v) => {
            setTitle(v);
            setTitleError(null);
          }}
        />
        <TextField
          label={t('groups.questDescriptionLabel')}
          value={description}
          maxLength={1000}
          multiline
          onChangeText={setDescription}
        />
        <Button label={t('groups.addQuest')} icon="add" loading={saving} onPress={onAdd} />
      </Card>
      <View style={styles.list}>
        {quests && quests.length > 0 ? (
          <AppText variant="smallBody" tone="body">
            {t('groups.poolOpen', { count: quests.length })}
          </AppText>
        ) : null}
        {list}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  form: {
    gap: Spacing.two,
  },
  list: {
    gap: Spacing.two,
  },
});
