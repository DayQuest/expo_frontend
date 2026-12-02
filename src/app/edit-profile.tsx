import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { TextField } from '@/components/ui/text-field';
import { Touchable } from '@/components/ui/touchable';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  bumpAvatarVersion,
  profilePictureUrl,
  useAvatarVersion,
  UserService,
} from '@/lib/api/user-service';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import { getImagePicker } from '@/lib/native/image-picker';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_AVATAR_BYTES = 10 * 1024 * 1024;

type PickedPhoto = {
  uri: string;
  file?: File;
  fileName?: string;
  mimeType?: string;
  fileSize?: number | null;
  isObjectUrl?: boolean;
};

export default function EditProfileScreen() {
  const { isGuest, isLoggedIn, username } = useAuth();
  const { palette } = useTheme();
  const { t } = useI18n();

  const displayName = username ?? '';
  const avatarVersion = useAvatarVersion(displayName);
  const currentAvatarUrl = profilePictureUrl(displayName, avatarVersion);

  const [picked, setPicked] = useState<PickedPhoto | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarMessage, setAvatarMessage] = useState<{ text: string; tone: 'success' | 'danger' } | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailSuccess, setEmailSuccess] = useState<string | null>(null);

  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current && typeof URL !== 'undefined') {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  const replacePicked = (next: PickedPhoto | null) => {
    if (objectUrlRef.current && typeof URL !== 'undefined') {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (next?.isObjectUrl) {
      objectUrlRef.current = next.uri;
    }
    setPicked(next);
  };

  const onChooseWebPhoto = () => {
    if (typeof document === 'undefined' || typeof URL === 'undefined') {
      setAvatarMessage({ text: t('editProfile.uploadError'), tone: 'danger' });
      return;
    }

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const lowerName = file.name.toLowerCase();
      const validType =
        file.type === 'image/jpeg' ||
        file.type === 'image/png' ||
        lowerName.endsWith('.jpg') ||
        lowerName.endsWith('.jpeg') ||
        lowerName.endsWith('.png');
      if (!validType) {
        setAvatarMessage({ text: t('editProfile.invalidFormat'), tone: 'danger' });
        return;
      }
      if (file.size > MAX_AVATAR_BYTES) {
        setAvatarMessage({ text: t('editProfile.fileTooLarge', { maxMb: 10 }), tone: 'danger' });
        return;
      }
      const uri = URL.createObjectURL(file);
      setAvatarMessage(null);
      replacePicked({
        uri,
        file,
        fileName: file.name,
        mimeType: file.type || undefined,
        fileSize: file.size,
        isObjectUrl: true,
      });
    };
    input.click();
  };

  const onChooseNativePhoto = async () => {
    const picker = getImagePicker();
    if (!picker) {
      setAvatarMessage({ text: t('editProfile.nativePickerUnavailable'), tone: 'danger' });
      return;
    }
    const perm = await picker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setAvatarMessage({ text: t('editProfile.photoPermissionRequired'), tone: 'danger' });
      return;
    }
    const result = await picker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    setAvatarMessage(null);
    replacePicked({
      uri: asset.uri,
      fileName: asset.fileName ?? undefined,
      mimeType: asset.mimeType ?? undefined,
      fileSize: asset.fileSize ?? undefined,
    });
  };

  const onChoosePhoto = () => {
    if (Platform.OS === 'web') {
      onChooseWebPhoto();
      return;
    }
    void onChooseNativePhoto();
  };

  const onUploadPhoto = async () => {
    if (!picked || avatarBusy) return;
    setAvatarBusy(true);
    setAvatarMessage(null);
    try {
      const res = await UserService.uploadProfilePicture({
        uri: picked.uri,
        file: picked.file,
        fileName: picked.fileName,
        mimeType: picked.mimeType,
        fileSize: picked.fileSize,
      });
      if (!res.ok) {
        setAvatarMessage({
          text: res.error ?? t('editProfile.uploadError'),
          tone: 'danger',
        });
        return;
      }
      bumpAvatarVersion(displayName);
      replacePicked(null);
      setAvatarMessage({ text: t('editProfile.uploadSuccess'), tone: 'success' });
    } finally {
      setAvatarBusy(false);
    }
  };

  const onUpdateEmail = async () => {
    let invalid = false;
    const trimmedEmail = email.trim();
    if (!EMAIL_RE.test(trimmedEmail)) {
      setEmailError(t('editProfile.emailInvalid'));
      invalid = true;
    } else {
      setEmailError(null);
    }

    if (!password) {
      setPasswordError(t('editProfile.passwordRequired'));
      invalid = true;
    } else {
      setPasswordError(null);
    }

    if (invalid) return;

    setEmailBusy(true);
    setEmailSuccess(null);
    try {
      const res = await UserService.updateEmail(trimmedEmail, password);
      if (!res.ok) {
        if (res.status === 401) {
          setPasswordError(res.error ?? t('editProfile.emailWrongPassword'));
        } else {
          setEmailError(res.error ?? t('editProfile.emailUpdateError'));
        }
        return;
      }
      setEmail('');
      setPassword('');
      setEmailSuccess(t('editProfile.emailUpdated'));
    } finally {
      setEmailBusy(false);
    }
  };

  if (isGuest || !isLoggedIn) {
    return (
      <Screen scroll contentStyle={styles.screen}>
        <ScreenHeader title={t('editProfile.title')} />
        <Card style={styles.section}>
          <AppText variant="normalBody" tone="body">
            {t('editProfile.guestBody')}
          </AppText>
          <Button label={t('auth.logIn')} onPress={() => router.push('/(auth)/login')} />
          <Button
            label={t('auth.register')}
            variant="outline"
            onPress={() => router.push('/(auth)/register')}
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen scroll contentStyle={styles.screen}>
      <ScreenHeader title={t('editProfile.title')} />

      <Card style={styles.section}>
        <AppText variant="mediumHeader">{t('editProfile.avatarSection')}</AppText>
        <View style={styles.avatarRow}>
          <Touchable
            accessibilityLabel={t('editProfile.choosePhoto')}
            disabled={avatarBusy}
            onPress={onChoosePhoto}>
            <Avatar
              key={`${displayName}-${picked ? 'preview' : (avatarVersion ?? 0)}`}
              uri={picked?.uri ?? currentAvatarUrl}
              name={displayName}
              size="xl"
              badge={
                <View
                  style={[
                    styles.cameraBadge,
                    { backgroundColor: palette.primaryButton, borderColor: palette.prim },
                  ]}>
                  <MaterialIcons name="photo-camera" size={14} color={palette.primaryButtonText} />
                </View>
              }
            />
          </Touchable>
          <View style={styles.avatarActions}>
            <Button
              label={t('editProfile.choosePhoto')}
              icon="photo-library"
              variant="outline"
              size="medium"
              disabled={avatarBusy}
              onPress={onChoosePhoto}
            />
            {picked ? (
              <Button
                label={avatarBusy ? t('editProfile.uploading') : t('editProfile.uploadPhoto')}
                variant="primary"
                size="medium"
                loading={avatarBusy}
                onPress={onUploadPhoto}
              />
            ) : null}
          </View>
        </View>
        {avatarMessage ? (
          <AppText variant="smallBody" tone={avatarMessage.tone}>
            {avatarMessage.text}
          </AppText>
        ) : null}
      </Card>

      <Card style={styles.section}>
        <AppText variant="mediumHeader">{t('editProfile.accountSection')}</AppText>
        <AppText variant="smallBody" tone="body">
          {t('editProfile.usernameLabel')}
        </AppText>
        <AppText variant="bigBody">@{displayName}</AppText>
      </Card>

      <Card style={styles.section}>
        <AppText variant="mediumHeader">{t('editProfile.emailSection')}</AppText>
        <TextField
          label={t('editProfile.newEmailLabel')}
          placeholder={t('editProfile.newEmailPlaceholder')}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          value={email}
          onChangeText={setEmail}
          error={emailError}
          editable={!emailBusy}
        />
        <TextField
          label={t('editProfile.currentPasswordLabel')}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          error={passwordError}
          editable={!emailBusy}
          onSubmitEditing={onUpdateEmail}
        />
        {emailSuccess ? (
          <AppText variant="smallBody" tone="success">
            {emailSuccess}
          </AppText>
        ) : null}
        <Button
          label={t('editProfile.updateEmailButton')}
          loading={emailBusy}
          onPress={onUpdateEmail}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: Spacing.four,
    paddingBottom: Spacing.six,
  },
  section: {
    gap: Spacing.three,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  cameraBadge: {
    width: 26,
    height: 26,
    borderRadius: Radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarActions: {
    flex: 1,
    gap: Spacing.two,
  },
});
