import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toast';
import { Spacing } from '@/constants/theme';
import { GROUP_NAME_MAX, GroupService } from '@/lib/api/group-service';
import { useI18n } from '@/lib/i18n';

export default function CreateGroupScreen() {
  const { t } = useI18n();
  const toast = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onCreate = async () => {
    if (!name.trim()) {
      setNameError(t('groups.nameRequired'));
      return;
    }
    setSaving(true);
    try {
      const group = await GroupService.create(name, description);
      if (!group) {
        toast.error(t('groups.createFailed'));
        return;
      }
      router.replace({ pathname: '/group/[id]', params: { id: group.id } });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll contentStyle={styles.screen}>
      <ScreenHeader title={t('groups.createTitle')} />
      <TextField
        label={t('groups.nameLabel')}
        placeholder={t('groups.namePlaceholder')}
        value={name}
        maxLength={GROUP_NAME_MAX}
        error={nameError}
        onChangeText={(v) => {
          setName(v);
          setNameError(null);
        }}
      />
      <TextField
        label={t('groups.descriptionLabel')}
        value={description}
        maxLength={300}
        multiline
        onChangeText={setDescription}
      />
      <Button label={t('groups.createSubmit')} loading={saving} onPress={onCreate} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: Spacing.three,
  },
});
