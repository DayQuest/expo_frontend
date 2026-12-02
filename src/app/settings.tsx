import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Modal, Platform, Pressable, Share, StyleSheet, Switch, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing, type ThemeMode } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ReportService, type BugReportReason } from '@/lib/api/report-service';
import { useAuth } from '@/lib/auth/auth-context';
import {
  AuthService,
  type TwoFactorSetupData,
  type TwoFactorStatus,
} from '@/lib/auth/auth-service';
import { copyToClipboard } from '@/lib/clipboard';
import { useI18n, type SupportedLanguage } from '@/lib/i18n';
import { logger } from '@/lib/logger';
import { NotificationPrefs } from '@/lib/notifications/prefs';
import { syncQuestReminders } from '@/lib/notifications/quest-reminders';

type Sheet = 'password' | 'delete' | '2fa-enable' | '2fa-disable' | '2fa-regen' | 'bug-report' | null;

export default function SettingsScreen() {
  const { signOut, isGuest, isLoggedIn, requireAuth } = useAuth();
  const { mode, setMode, palette } = useTheme();
  const { language, setLanguage, t } = useI18n();

  const [sheet, setSheet] = useState<Sheet>(null);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');

  const [oldError, setOldError] = useState<string | null>(null);
  const [newError, setNewError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmDeleteStep, setConfirmDeleteStep] = useState(false);
  const [exportingData, setExportingData] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [twoFactorStatus, setTwoFactorStatus] = useState<TwoFactorStatus | null>(null);
  const [twoFactorMethodChoice, setTwoFactorMethodChoice] = useState<'TOTP' | 'EMAIL'>('TOTP');
  const [twoFactorSetup, setTwoFactorSetup] = useState<TwoFactorSetupData | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [twoFactorPassword, setTwoFactorPassword] = useState('');
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);
  const [twoFactorInfo, setTwoFactorInfo] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  const [bugReason, setBugReason] = useState<BugReportReason>('BUG_REPORT');
  const [bugDescription, setBugDescription] = useState('');
  const [bugIncludeDiagnostics, setBugIncludeDiagnostics] = useState(true);
  const [bugError, setBugError] = useState<string | null>(null);

  const [pushEnabled, setPushEnabled] = useState(true);
  const [morningEnabled, setMorningEnabled] = useState(true);
  const [followerEnabled, setFollowerEnabled] = useState(true);
  const [likesEnabled, setLikesEnabled] = useState(true);
  const [marketingEnabled, setMarketingEnabled] = useState(false);

  const refreshTwoFactorStatus = useCallback(async () => {
    if (!isLoggedIn || isGuest) {
      setTwoFactorStatus(null);
      return;
    }
    const status = await AuthService.getTwoFactorStatus();
    setTwoFactorStatus(status);
  }, [isGuest, isLoggedIn]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [push, morning, follower, likes, marketing, tfa] = await Promise.all([
        NotificationPrefs.getPushEnabled(),
        NotificationPrefs.getMorningQuestEnabled(),
        NotificationPrefs.getNewFollowerEnabled(),
        NotificationPrefs.getLikesCommentsEnabled(),
        NotificationPrefs.getMarketingEnabled(),
        isLoggedIn && !isGuest ? AuthService.getTwoFactorStatus() : Promise.resolve(null),
      ]);
      if (cancelled) return;
      setPushEnabled(push);
      setMorningEnabled(morning);
      setFollowerEnabled(follower);
      setLikesEnabled(likes);
      setMarketingEnabled(marketing);
      setTwoFactorStatus(tfa);
    })();
    return () => {
      cancelled = true;
    };
  }, [isGuest, isLoggedIn]);

  const applyReminderSync = async () => {
    const result = await syncQuestReminders();
    if (!result.ok) setToast(result.message);
  };

  const resetSheetFields = () => {
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setDeletePassword('');
    setOldError(null);
    setNewError(null);
    setConfirmError(null);
    setDeleteError(null);
    setConfirmDeleteStep(false);
    setTwoFactorSetup(null);
    setTwoFactorCode('');
    setTwoFactorPassword('');
    setTwoFactorError(null);
    setTwoFactorInfo(null);
    setRecoveryCodes(null);
    setBugReason('BUG_REPORT');
    setBugDescription('');
    setBugIncludeDiagnostics(true);
    setBugError(null);
  };

  const closeSheet = () => {
    if (loading) return;
    setSheet(null);
    resetSheetFields();
  };

  const onChangePassword = async () => {
    let invalid = false;
    if (!oldPassword) {
      setOldError(t('settings.currentPasswordRequired'));
      invalid = true;
    } else setOldError(null);

    if (!newPassword || newPassword.length < 6) {
      setNewError(t('settings.newPasswordShort'));
      invalid = true;
    } else setNewError(null);

    if (confirmPassword !== newPassword) {
      setConfirmError(t('settings.passwordsMismatch'));
      invalid = true;
    } else setConfirmError(null);

    if (invalid) return;

    setLoading(true);
    try {
      const ok = await AuthService.changePassword(oldPassword, newPassword);
      if (!ok) {
        setOldError(t('settings.changePasswordFailed'));
        return;
      }
      setSheet(null);
      resetSheetFields();
      setToast(t('settings.passwordUpdated'));
    } finally {
      setLoading(false);
    }
  };

  const onDeleteAccount = async () => {
    if (!deletePassword) {
      setDeleteError(t('settings.deletePasswordRequired'));
      return;
    }
    setDeleteError(null);
    setLoading(true);
    try {
      const ok = await AuthService.deleteAccount(deletePassword);
      if (!ok) {
        setDeleteError(t('settings.deleteFailed'));
        return;
      }
      await signOut();
      router.replace('/(auth)/welcome');
    } finally {
      setLoading(false);
    }
  };

  const confirmDelete = () => {
    if (!deletePassword) {
      setDeleteError(t('settings.deletePasswordRequired'));
      return;
    }
    setDeleteError(null);
    setConfirmDeleteStep(true);
  };

  const onStartTwoFactorSetup = async (method: 'TOTP' | 'EMAIL') => {
    setTwoFactorError(null);
    setTwoFactorInfo(null);
    setTwoFactorMethodChoice(method);
    setLoading(true);
    try {
      const data = await AuthService.setupTwoFactor(method);
      if (!data) {
        setTwoFactorError(t('twoFactor.setupError'));
        return;
      }
      setTwoFactorSetup(data);
    } finally {
      setLoading(false);
    }
  };

  const onEnableTwoFactor = async () => {
    setTwoFactorError(null);
    if (!twoFactorCode.trim()) {
      setTwoFactorError(t('twoFactor.errorCodeEmpty'));
      return;
    }
    setLoading(true);
    try {
      const result = await AuthService.enableTwoFactor(twoFactorMethodChoice, twoFactorCode);
      if (!result.ok || !result.data) {
        setTwoFactorError(result.error || t('twoFactor.errorInvalidCode'));
        return;
      }
      setRecoveryCodes(result.data.recoveryCodes ?? []);
      setToast(t('twoFactor.enableSuccess'));
      await refreshTwoFactorStatus();
    } finally {
      setLoading(false);
    }
  };

  const onRequestDisableEmailCode = async () => {
    setTwoFactorError(null);
    setTwoFactorInfo(null);
    setLoading(true);
    try {
      const ok = await AuthService.requestDisableTwoFactorEmailCode();
      if (ok) {
        setTwoFactorInfo(t('twoFactor.emailCodeSent'));
      } else {
        setTwoFactorError(t('twoFactor.resendError'));
      }
    } finally {
      setLoading(false);
    }
  };

  const onDisableTwoFactor = async () => {
    setTwoFactorError(null);
    if (!twoFactorPassword && !twoFactorCode.trim()) {
      setTwoFactorError(t('twoFactor.disableNeedCredential'));
      return;
    }
    setLoading(true);
    try {
      const result = await AuthService.disableTwoFactor({
        password: twoFactorPassword || undefined,
        code: twoFactorCode.trim() || undefined,
      });
      if (!result.ok) {
        setTwoFactorError(result.error || t('twoFactor.disableError'));
        return;
      }
      setSheet(null);
      resetSheetFields();
      setToast(t('twoFactor.disableSuccess'));
      await refreshTwoFactorStatus();
    } finally {
      setLoading(false);
    }
  };

  const onRegenerateRecoveryCodes = async () => {
    setTwoFactorError(null);
    if (!twoFactorPassword && !twoFactorCode.trim()) {
      setTwoFactorError(t('twoFactor.disableNeedCredential'));
      return;
    }
    setLoading(true);
    try {
      const result = await AuthService.regenerateRecoveryCodes({
        password: twoFactorPassword || undefined,
        code: twoFactorCode.trim() || undefined,
      });
      if (!result.ok || !result.recoveryCodes) {
        setTwoFactorError(result.error || t('twoFactor.disableError'));
        return;
      }
      setRecoveryCodes(result.recoveryCodes);
      setToast(t('twoFactor.regenerateSuccess'));
      await refreshTwoFactorStatus();
    } finally {
      setLoading(false);
    }
  };

  const onCopyDiagnostics = async () => {
    const diagnostics = logger.formatDiagnostics({
      language,
      theme: mode,
      isGuest,
      isLoggedIn,
    });
    const ok = await copyToClipboard(diagnostics);
    setToast(ok ? t('diagnostics.copied') : t('diagnostics.copyFailed'));
  };

  const onExportData = async () => {
    if (exportingData) return;
    setExportingData(true);
    try {
      const result = await AuthService.exportUserData();
      if (!result.ok || !result.json) {
        setToast(result.error || t('settings.exportDataError'));
        return;
      }

      if (
        Platform.OS === 'web' &&
        typeof document !== 'undefined' &&
        typeof URL !== 'undefined' &&
        typeof Blob !== 'undefined'
      ) {
        const blob = new Blob([result.json], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = 'dayquest-data-export.json';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
        setToast(t('settings.exportDataSuccess'));
        return;
      }

      const copied = await copyToClipboard(result.json);
      if (copied) {
        setToast(t('settings.exportDataCopied'));
        return;
      }
      await Share.share({ message: result.json });
      setToast(t('settings.exportDataSuccess'));
    } catch {
      setToast(t('settings.exportDataError'));
    } finally {
      setExportingData(false);
    }
  };

  const onSubmitBugReport = async () => {
    const trimmed = bugDescription.trim();
    if (trimmed.length < 10) {
      setBugError(t('bugReport.descriptionTooShort'));
      return;
    }
    setBugError(null);
    setLoading(true);
    try {
      const diagnostics = bugIncludeDiagnostics
        ? `\n\n${logger.formatDiagnostics({ language, theme: mode, isGuest, isLoggedIn })}`
        : '';
      const payload = `${trimmed}${diagnostics}`.slice(0, 3500);
      const ok = await ReportService.submitBugReport({
        description: payload,
        reason: bugReason,
      });
      if (!ok) {
        setBugError(t('bugReport.submitError'));
        return;
      }
      setSheet(null);
      resetSheetFields();
      setToast(t('bugReport.submitSuccess'));
    } finally {
      setLoading(false);
    }
  };

  const twoFactorMethodLabel =
    twoFactorStatus?.method === 'EMAIL' ? t('twoFactor.methodEmail') : t('twoFactor.methodTotp');

  return (
    <Screen scroll contentStyle={styles.screen}>
      <Button
        label={t('common.back')}
        variant="subtle"
        size="small"
        fullWidth={false}
        onPress={() => router.back()}
      />

      <AppText variant="bigHeader">{t('settings.title')}</AppText>
      {toast ? (
        <AppText variant="smallBody" tone="success">
          {toast}
        </AppText>
      ) : null}

      <View style={[styles.section, { backgroundColor: palette.prim }]}>
        <AppText variant="mediumHeader">{t('settings.appearanceSection')}</AppText>
        <View style={[styles.segmentedRow, { backgroundColor: palette.scnd }]}>
          {(
            [
              { key: 'light', label: t('theme.light') },
              { key: 'dark', label: t('theme.dark') },
              { key: 'oled', label: t('theme.oled') },
            ] as const satisfies readonly { key: ThemeMode; label: string }[]
          ).map((item) => {
            const active = mode === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => void setMode(item.key)}
                style={[
                  styles.segmentOption,
                  active && { backgroundColor: palette.prim },
                ]}>
                <AppText variant="smallBody" tone={active ? 'header' : 'body'}>
                  {item.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.section, { backgroundColor: palette.prim }]}>
        <AppText variant="mediumHeader">{t('settings.languageSection')}</AppText>
        <View style={[styles.segmentedRow, { backgroundColor: palette.scnd }]}>
          {(
            [
              { key: 'de', label: t('language.de') },
              { key: 'en', label: t('language.en') },
            ] as const satisfies readonly { key: SupportedLanguage; label: string }[]
          ).map((item) => {
            const active = language === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => void setLanguage(item.key)}
                style={[
                  styles.segmentOption,
                  active && { backgroundColor: palette.prim },
                ]}>
                <AppText variant="smallBody" tone={active ? 'header' : 'body'}>
                  {item.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.section, { backgroundColor: palette.prim }]}>
        <AppText variant="mediumHeader">{t('settings.accountSection')}</AppText>
        {isGuest || !isLoggedIn ? (
          <>
            <AppText variant="normalBody" tone="body">
              {t('guest.actionRequiredBody')}
            </AppText>
            <Button
              label={t('auth.logIn')}
              variant="primary"
              size="medium"
              onPress={() => router.push('/(auth)/login')}
            />
            <Button
              label={t('auth.register')}
              variant="outline"
              size="medium"
              onPress={() => router.push('/(auth)/register')}
            />
          </>
        ) : (
          <>
            <Button
              label={t('settings.changePassword')}
              variant="outline"
              size="medium"
              onPress={() => {
                resetSheetFields();
                setSheet('password');
              }}
            />
            <View
              style={[
                styles.twoFactorBox,
                { backgroundColor: palette.scnd, borderColor: palette.border },
              ]}>
              <AppText variant="normalBody">{t('twoFactor.sectionTitle')}</AppText>
              <AppText variant="smallBody" tone="body">
                {twoFactorStatus?.enabled
                  ? t('twoFactor.statusEnabled', { method: twoFactorMethodLabel })
                  : t('twoFactor.statusDisabled')}
              </AppText>
              {twoFactorStatus?.enabled ? (
                <AppText variant="smallBody" tone="body">
                  {t('twoFactor.remainingRecoveryCodes', {
                    count: twoFactorStatus.remainingRecoveryCodes,
                  })}
                </AppText>
              ) : null}
              {twoFactorStatus?.enabled ? (
                <View style={styles.twoFactorActions}>
                  <Button
                    label={t('twoFactor.regenerateCodesButton')}
                    variant="outline"
                    size="small"
                    onPress={() => {
                      resetSheetFields();
                      setSheet('2fa-regen');
                    }}
                  />
                  <Button
                    label={t('twoFactor.disableButton')}
                    variant="danger"
                    size="small"
                    onPress={() => {
                      resetSheetFields();
                      setSheet('2fa-disable');
                    }}
                  />
                </View>
              ) : (
                <Button
                  label={t('twoFactor.enableButton')}
                  variant="primary"
                  size="small"
                  onPress={() => {
                    resetSheetFields();
                    setSheet('2fa-enable');
                  }}
                />
              )}
            </View>
            <Button
              label={t('settings.activeSessions')}
              variant="outline"
              size="medium"
              onPress={() => router.push('/sessions' as unknown as Href)}
            />
            <Button
              label={t('settings.exportData')}
              variant="outline"
              size="medium"
              loading={exportingData}
              onPress={() => void onExportData()}
            />
            <Button
              label={t('settings.blockedAccounts')}
              variant="outline"
              size="medium"
              onPress={() => router.push('/blocked-users' as unknown as Href)}
            />
            <Button
              label={t('settings.deleteAccount')}
              variant="danger"
              size="medium"
              onPress={() => {
                resetSheetFields();
                setSheet('delete');
              }}
            />
          </>
        )}
      </View>

      {!isGuest && isLoggedIn ? (
        <View style={[styles.section, { backgroundColor: palette.prim }]}>
          <AppText variant="mediumHeader">{t('settings.notificationsSection')}</AppText>
          <PrefRow
            label={t('settings.pushNotifications')}
            value={pushEnabled}
            onChange={async (value) => {
              setPushEnabled(value);
              await NotificationPrefs.setPushEnabled(value);
              await applyReminderSync();
            }}
          />
          <PrefRow
            label={t('settings.morningQuest')}
            value={morningEnabled}
            onChange={async (value) => {
              setMorningEnabled(value);
              await NotificationPrefs.setMorningQuestEnabled(value);
              await applyReminderSync();
            }}
          />
          <PrefRow
            label={t('settings.newFollowers')}
            value={followerEnabled}
            onChange={async (value) => {
              setFollowerEnabled(value);
              await NotificationPrefs.setNewFollowerEnabled(value);
            }}
          />
          <PrefRow
            label={t('settings.likesComments')}
            value={likesEnabled}
            onChange={async (value) => {
              setLikesEnabled(value);
              await NotificationPrefs.setLikesCommentsEnabled(value);
            }}
          />
          <PrefRow
            label={t('settings.marketing')}
            value={marketingEnabled}
            onChange={async (value) => {
              setMarketingEnabled(value);
              await NotificationPrefs.setMarketingEnabled(value);
            }}
          />
          <Button
            label={t('settings.questReminderTimes')}
            variant="outline"
            size="medium"
            onPress={() => router.push('/reminders' as unknown as Href)}
          />
        </View>
      ) : null}

      <View style={[styles.section, { backgroundColor: palette.prim }]}>
        <AppText variant="mediumHeader">{t('bugReport.sectionTitle')}</AppText>
        <Button
          label={t('bugReport.openButton')}
          variant="outline"
          size="medium"
          onPress={() => {
            if (!requireAuth(t('guest.reasonBugReport'))) return;
            resetSheetFields();
            setSheet('bug-report');
          }}
        />
        <Button
          label={t('diagnostics.copyButton')}
          variant="subtle"
          size="medium"
          onPress={() => void onCopyDiagnostics()}
        />
      </View>

      <View style={[styles.section, { backgroundColor: palette.prim }]}>
        <AppText variant="mediumHeader">{t('settings.legalSection')}</AppText>
        <Button
          label={t('settings.termsOfService')}
          variant="subtle"
          size="medium"
          onPress={() => router.push('/legal/agb' as unknown as Href)}
        />
        <Button
          label={t('settings.privacyPolicy')}
          variant="subtle"
          size="medium"
          onPress={() => router.push('/legal/datenschutz' as unknown as Href)}
        />
        <Button
          label={t('settings.imprint')}
          variant="subtle"
          size="medium"
          onPress={() => router.push('/legal/imprint' as unknown as Href)}
        />
      </View>

      <Modal visible={sheet !== null} transparent animationType="fade" onRequestClose={closeSheet}>
        <Pressable
          style={[styles.backdrop, { backgroundColor: palette.backdrop }]}
          onPress={closeSheet}>
          <Pressable
            style={[styles.sheet, { backgroundColor: palette.prim }]}
            onPress={(e) => e.stopPropagation()}>
            {sheet === 'password' ? (
              <>
                <AppText variant="mediumHeader">{t('settings.changePasswordTitle')}</AppText>
                <TextField
                  label={t('settings.currentPasswordLabel')}
                  secureTextEntry
                  value={oldPassword}
                  onChangeText={setOldPassword}
                  error={oldError}
                  editable={!loading}
                />
                <TextField
                  label={t('settings.newPasswordLabel')}
                  secureTextEntry
                  value={newPassword}
                  onChangeText={setNewPassword}
                  error={newError}
                  editable={!loading}
                  valid={newPassword.length >= 6}
                />
                <TextField
                  label={t('settings.confirmNewPasswordLabel')}
                  secureTextEntry
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  error={confirmError}
                  editable={!loading}
                />
                <Button label={t('common.save')} loading={loading} onPress={onChangePassword} />
                <Button
                  label={t('common.cancel')}
                  variant="subtle"
                  size="medium"
                  disabled={loading}
                  onPress={closeSheet}
                />
              </>
            ) : null}

            {sheet === 'delete' ? (
              <>
                <AppText variant="mediumHeader">{t('settings.deleteTitle')}</AppText>
                <AppText variant="normalBody" tone="body">
                  {confirmDeleteStep
                    ? t('settings.deletePromptConfirm')
                    : t('settings.deletePromptPassword')}
                </AppText>
                {!confirmDeleteStep ? (
                  <TextField
                    label={t('auth.password')}
                    secureTextEntry
                    value={deletePassword}
                    onChangeText={setDeletePassword}
                    error={deleteError}
                    editable={!loading}
                  />
                ) : deleteError ? (
                  <AppText variant="smallBody" tone="danger">
                    {deleteError}
                  </AppText>
                ) : null}
                {confirmDeleteStep ? (
                  <>
                    <Button
                      label={t('settings.yesDeletePermanently')}
                      variant="danger"
                      loading={loading}
                      onPress={onDeleteAccount}
                    />
                    <Button
                      label={t('settings.goBack')}
                      variant="outline"
                      size="medium"
                      disabled={loading}
                      onPress={() => setConfirmDeleteStep(false)}
                    />
                  </>
                ) : (
                  <Button
                    label={t('settings.deleteForever')}
                    variant="danger"
                    loading={loading}
                    onPress={confirmDelete}
                  />
                )}
                <Button
                  label={t('common.cancel')}
                  variant="subtle"
                  size="medium"
                  disabled={loading}
                  onPress={closeSheet}
                />
              </>
            ) : null}

            {sheet === '2fa-enable' ? (
              recoveryCodes ? (
                <>
                  <AppText variant="mediumHeader">{t('twoFactor.recoveryTitle')}</AppText>
                  <AppText variant="smallBody" tone="body">
                    {t('twoFactor.recoveryWarning')}
                  </AppText>
                  <View style={[styles.codeBox, { backgroundColor: palette.scnd }]}>
                    {recoveryCodes.map((rc) => (
                      <AppText key={rc} variant="normalBody" style={styles.mono}>
                        {rc}
                      </AppText>
                    ))}
                  </View>
                  <Button
                    label={t('twoFactor.copyAllCodes')}
                    variant="outline"
                    size="medium"
                    onPress={async () => {
                      if (await copyToClipboard(recoveryCodes.join('\n'))) {
                        setTwoFactorInfo(t('twoFactor.codesCopied'));
                      }
                    }}
                  />
                  {twoFactorInfo ? (
                    <AppText variant="smallBody" tone="success">
                      {twoFactorInfo}
                    </AppText>
                  ) : null}
                  <Button label={t('common.done')} onPress={closeSheet} />
                </>
              ) : !twoFactorSetup ? (
                <>
                  <AppText variant="mediumHeader">{t('twoFactor.sectionTitle')}</AppText>
                  <AppText variant="normalBody" tone="body">
                    {t('twoFactor.chooseMethod')}
                  </AppText>
                  {twoFactorError ? (
                    <AppText variant="smallBody" tone="danger">
                      {twoFactorError}
                    </AppText>
                  ) : null}
                  <Button
                    label={t('twoFactor.methodTotpOption')}
                    loading={loading}
                    onPress={() => onStartTwoFactorSetup('TOTP')}
                  />
                  <Button
                    label={t('twoFactor.methodEmailOption')}
                    variant="outline"
                    loading={loading}
                    onPress={() => onStartTwoFactorSetup('EMAIL')}
                  />
                  <Button
                    label={t('common.cancel')}
                    variant="subtle"
                    size="medium"
                    disabled={loading}
                    onPress={closeSheet}
                  />
                </>
              ) : (
                <>
                  <AppText variant="mediumHeader">{t('twoFactor.enableButton')}</AppText>
                  {twoFactorSetup.method === 'TOTP' ? (
                    <>
                      <AppText variant="smallBody" tone="body">
                        {t('twoFactor.setupStep1Totp')}
                      </AppText>
                      {twoFactorSetup.secretKey ? (
                        <View style={[styles.codeBox, { backgroundColor: palette.scnd }]}>
                          <AppText variant="smallBody" tone="body">
                            {t('twoFactor.setupSecretLabel')}
                          </AppText>
                          <AppText variant="normalBody" style={styles.mono} selectable>
                            {twoFactorSetup.secretKey}
                          </AppText>
                          <Button
                            label={t('twoFactor.copySecret')}
                            variant="outline"
                            size="small"
                            onPress={async () => {
                              if (
                                twoFactorSetup.secretKey &&
                                (await copyToClipboard(twoFactorSetup.secretKey))
                              ) {
                                setTwoFactorInfo(t('twoFactor.secretCopied'));
                              }
                            }}
                          />
                        </View>
                      ) : null}
                    </>
                  ) : (
                    <AppText variant="normalBody" tone="body">
                      {t('twoFactor.setupEmailSent')}
                    </AppText>
                  )}

                  <TextField
                    label={t('twoFactor.setupStep2Code')}
                    placeholder={t('twoFactor.codePlaceholder')}
                    keyboardType="number-pad"
                    value={twoFactorCode}
                    onChangeText={setTwoFactorCode}
                    editable={!loading}
                    onSubmitEditing={onEnableTwoFactor}
                  />
                  {twoFactorError ? (
                    <AppText variant="smallBody" tone="danger">
                      {twoFactorError}
                    </AppText>
                  ) : null}
                  {twoFactorInfo ? (
                    <AppText variant="smallBody" tone="success">
                      {twoFactorInfo}
                    </AppText>
                  ) : null}
                  <Button
                    label={t('twoFactor.confirmEnableButton')}
                    loading={loading}
                    onPress={onEnableTwoFactor}
                  />
                  <Button
                    label={t('common.cancel')}
                    variant="subtle"
                    size="medium"
                    disabled={loading}
                    onPress={closeSheet}
                  />
                </>
              )
            ) : null}

            {sheet === '2fa-disable' ? (
              <>
                <AppText variant="mediumHeader">{t('twoFactor.disableTitle')}</AppText>
                <AppText variant="normalBody" tone="body">
                  {t('twoFactor.disableBody')}
                </AppText>
                {twoFactorStatus?.method === 'EMAIL' ? (
                  <Button
                    label={t('twoFactor.sendEmailCodeButton')}
                    variant="outline"
                    size="small"
                    loading={loading}
                    onPress={onRequestDisableEmailCode}
                  />
                ) : null}
                <TextField
                  label={t('twoFactor.disablePasswordLabel')}
                  secureTextEntry
                  value={twoFactorPassword}
                  onChangeText={setTwoFactorPassword}
                  editable={!loading}
                />
                <TextField
                  label={t('twoFactor.disableCodeLabel')}
                  autoCapitalize="characters"
                  value={twoFactorCode}
                  onChangeText={setTwoFactorCode}
                  editable={!loading}
                />
                {twoFactorError ? (
                  <AppText variant="smallBody" tone="danger">
                    {twoFactorError}
                  </AppText>
                ) : null}
                {twoFactorInfo ? (
                  <AppText variant="smallBody" tone="success">
                    {twoFactorInfo}
                  </AppText>
                ) : null}
                <Button
                  label={t('twoFactor.confirmDisableButton')}
                  variant="danger"
                  loading={loading}
                  onPress={onDisableTwoFactor}
                />
                <Button
                  label={t('common.cancel')}
                  variant="subtle"
                  size="medium"
                  disabled={loading}
                  onPress={closeSheet}
                />
              </>
            ) : null}

            {sheet === '2fa-regen' ? (
              recoveryCodes ? (
                <>
                  <AppText variant="mediumHeader">{t('twoFactor.recoveryTitle')}</AppText>
                  <AppText variant="smallBody" tone="body">
                    {t('twoFactor.recoveryWarning')}
                  </AppText>
                  <View style={[styles.codeBox, { backgroundColor: palette.scnd }]}>
                    {recoveryCodes.map((rc) => (
                      <AppText key={rc} variant="normalBody" style={styles.mono}>
                        {rc}
                      </AppText>
                    ))}
                  </View>
                  <Button
                    label={t('twoFactor.copyAllCodes')}
                    variant="outline"
                    size="medium"
                    onPress={async () => {
                      if (await copyToClipboard(recoveryCodes.join('\n'))) {
                        setTwoFactorInfo(t('twoFactor.codesCopied'));
                      }
                    }}
                  />
                  {twoFactorInfo ? (
                    <AppText variant="smallBody" tone="success">
                      {twoFactorInfo}
                    </AppText>
                  ) : null}
                  <Button label={t('common.done')} onPress={closeSheet} />
                </>
              ) : (
                <>
                  <AppText variant="mediumHeader">{t('twoFactor.regenerateTitle')}</AppText>
                  <AppText variant="normalBody" tone="body">
                    {t('twoFactor.regenerateBody')}
                  </AppText>
                  <TextField
                    label={t('twoFactor.disablePasswordLabel')}
                    secureTextEntry
                    value={twoFactorPassword}
                    onChangeText={setTwoFactorPassword}
                    editable={!loading}
                  />
                  <TextField
                    label={t('twoFactor.disableCodeLabel')}
                    autoCapitalize="characters"
                    value={twoFactorCode}
                    onChangeText={setTwoFactorCode}
                    editable={!loading}
                  />
                  {twoFactorError ? (
                    <AppText variant="smallBody" tone="danger">
                      {twoFactorError}
                    </AppText>
                  ) : null}
                  <Button
                    label={t('twoFactor.regenerateConfirmButton')}
                    loading={loading}
                    onPress={onRegenerateRecoveryCodes}
                  />
                  <Button
                    label={t('common.cancel')}
                    variant="subtle"
                    size="medium"
                    disabled={loading}
                    onPress={closeSheet}
                  />
                </>
              )
            ) : null}

            {sheet === 'bug-report' ? (
              <>
                <AppText variant="mediumHeader">{t('bugReport.title')}</AppText>
                <AppText variant="smallBody" tone="body">
                  {t('bugReport.subtitle')}
                </AppText>
                <View style={[styles.segmentedRow, { backgroundColor: palette.scnd }]}>
                  {(
                    [
                      { key: 'BUG_REPORT', label: t('bugReport.categoryBug') },
                      { key: 'FEEDBACK', label: t('bugReport.categoryFeedback') },
                    ] as const satisfies readonly { key: BugReportReason; label: string }[]
                  ).map((item) => {
                    const active = bugReason === item.key;
                    return (
                      <Pressable
                        key={item.key}
                        onPress={() => setBugReason(item.key)}
                        style={[
                          styles.segmentOption,
                          active && { backgroundColor: palette.prim },
                        ]}>
                        <AppText variant="smallBody" tone={active ? 'header' : 'body'}>
                          {item.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
                <TextField
                  label={t('bugReport.descriptionLabel')}
                  placeholder={t('bugReport.descriptionPlaceholder')}
                  value={bugDescription}
                  onChangeText={setBugDescription}
                  error={bugError}
                  editable={!loading}
                  multiline
                  style={styles.bugInput}
                />
                <PrefRow
                  label={t('bugReport.includeDiagnostics')}
                  value={bugIncludeDiagnostics}
                  onChange={setBugIncludeDiagnostics}
                />
                <Button
                  label={t('bugReport.submitButton')}
                  loading={loading}
                  onPress={onSubmitBugReport}
                />
                <Button
                  label={t('common.cancel')}
                  variant="subtle"
                  size="medium"
                  disabled={loading}
                  onPress={closeSheet}
                />
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

function PrefRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void | Promise<void>;
}) {
  const { palette } = useTheme();

  return (
    <View style={styles.prefRow}>
      <AppText variant="normalBody" style={styles.prefLabel}>
        {label}
      </AppText>
      <Switch
        value={value}
        onValueChange={(next) => {
          void onChange(next);
        }}
        trackColor={{ false: palette.scnd, true: palette.success }}
        thumbColor={palette.header}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: Spacing.four,
    paddingBottom: Spacing.six,
  },
  section: {
    gap: Spacing.two,
    borderRadius: Radius.card,
    padding: Spacing.three,
  },
  segmentedRow: {
    flexDirection: 'row',
    borderRadius: Radius.pill,
    padding: Spacing.one,
    gap: Spacing.one,
  },
  segmentOption: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
  twoFactorBox: {
    borderRadius: Radius.field,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  twoFactorActions: {
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  codeBox: {
    borderRadius: Radius.field,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  mono: {
    fontVariant: ['tabular-nums'],
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingVertical: Spacing.one,
  },
  prefLabel: {
    flex: 1,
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
  bugInput: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
});
