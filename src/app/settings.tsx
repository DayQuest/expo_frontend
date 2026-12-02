import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Share, StyleSheet, Switch, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ListRow } from '@/components/ui/list-row';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Sheet } from '@/components/ui/sheet';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toast';
import { FontFamily, Radius, Spacing, type ThemeMode } from '@/constants/theme';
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

type SheetKind = 'password' | 'logout' | 'delete' | '2fa-enable' | '2fa-disable' | '2fa-regen' | 'bug-report' | null;

export default function SettingsScreen() {
  const { signOut, isGuest, isLoggedIn, requireAuth } = useAuth();
  const { mode, setMode, palette } = useTheme();
  const { language, setLanguage, t } = useI18n();
  const toast = useToast();
  const signedIn = isLoggedIn && !isGuest;

  const [sheet, setSheet] = useState<SheetKind>(null);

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
    if (!result.ok) toast.error(result.message);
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

  const openSheet = (kind: Exclude<SheetKind, null>) => {
    resetSheetFields();
    setSheet(kind);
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
      toast.success(t('settings.passwordUpdated'));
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

  const onLogout = async () => {
    setLoading(true);
    try {
      await signOut();
      setSheet(null);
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
      toast.success(t('twoFactor.enableSuccess'));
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
      toast.success(t('twoFactor.disableSuccess'));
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
      toast.success(t('twoFactor.regenerateSuccess'));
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
    if (ok) toast.success(t('diagnostics.copied'));
    else toast.error(t('diagnostics.copyFailed'));
  };

  const onExportData = async () => {
    if (exportingData) return;
    setExportingData(true);
    try {
      const result = await AuthService.exportUserData();
      if (!result.ok || !result.json) {
        toast.error(result.error || t('settings.exportDataError'));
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
        toast.success(t('settings.exportDataSuccess'));
        return;
      }

      const copied = await copyToClipboard(result.json);
      if (copied) {
        toast.success(t('settings.exportDataCopied'));
        return;
      }
      await Share.share({ message: result.json });
      toast.success(t('settings.exportDataSuccess'));
    } catch {
      toast.error(t('settings.exportDataError'));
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
      toast.success(t('bugReport.submitSuccess'));
    } finally {
      setLoading(false);
    }
  };

  const twoFactorMethodLabel =
    twoFactorStatus?.method === 'EMAIL' ? t('twoFactor.methodEmail') : t('twoFactor.methodTotp');

  const feedback = (
    <>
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
    </>
  );

  const recoveryCodesView = recoveryCodes ? (
    <>
      <View style={[styles.codeBox, { backgroundColor: palette.scnd, borderColor: palette.border }]}>
        {recoveryCodes.map((rc) => (
          <AppText key={rc} variant="bigBody" style={styles.mono} selectable>
            {rc}
          </AppText>
        ))}
      </View>
      <Button
        label={t('twoFactor.copyAllCodes')}
        icon="content-copy"
        variant="outline"
        size="medium"
        onPress={async () => {
          if (await copyToClipboard(recoveryCodes.join('\n'))) {
            setTwoFactorInfo(t('twoFactor.codesCopied'));
          }
        }}
      />
      {feedback}
      <Button label={t('common.done')} onPress={closeSheet} />
    </>
  ) : null;

  const cancelButton = (
    <Button
      label={t('common.cancel')}
      variant="subtle"
      size="medium"
      disabled={loading}
      onPress={closeSheet}
    />
  );

  /** Title/description and body for whichever sheet is open. */
  const sheetContent = (): { title?: string; description?: string; body: React.ReactNode } => {
    switch (sheet) {
      case 'password':
        return {
          title: t('settings.changePasswordTitle'),
          body: (
            <>
              <TextField
                label={t('settings.currentPasswordLabel')}
                secureTextEntry
                value={oldPassword}
                onChangeText={setOldPassword}
                error={oldError}
                editable={!loading}
                autoComplete="current-password"
              />
              <TextField
                label={t('settings.newPasswordLabel')}
                secureTextEntry
                value={newPassword}
                onChangeText={setNewPassword}
                error={newError}
                editable={!loading}
                valid={newPassword.length >= 6}
                autoComplete="new-password"
              />
              <TextField
                label={t('settings.confirmNewPasswordLabel')}
                secureTextEntry
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                error={confirmError}
                editable={!loading}
                valid={confirmPassword.length > 0 && confirmPassword === newPassword}
                autoComplete="new-password"
              />
              <Button label={t('common.save')} loading={loading} onPress={onChangePassword} />
              {cancelButton}
            </>
          ),
        };

      case 'logout':
        return {
          title: t('settings.logOutTitle'),
          description: t('settings.logOutPrompt'),
          body: (
            <>
              <Button
                label={t('profile.logOut')}
                icon="logout"
                variant="danger"
                loading={loading}
                onPress={onLogout}
              />
              {cancelButton}
            </>
          ),
        };

      case 'delete':
        return {
          title: t('settings.deleteTitle'),
          description: confirmDeleteStep
            ? t('settings.deletePromptConfirm')
            : t('settings.deletePromptPassword'),
          body: (
            <>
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
              {cancelButton}
            </>
          ),
        };

      case '2fa-enable':
        if (recoveryCodes) {
          return {
            title: t('twoFactor.recoveryTitle'),
            description: t('twoFactor.recoveryWarning'),
            body: recoveryCodesView,
          };
        }
        if (!twoFactorSetup) {
          return {
            title: t('twoFactor.sectionTitle'),
            description: t('twoFactor.chooseMethod'),
            body: (
              <>
                {feedback}
                <ListRow
                  title={t('twoFactor.methodTotpOption')}
                  icon="qr-code-2"
                  disabled={loading}
                  onPress={() => onStartTwoFactorSetup('TOTP')}
                />
                <ListRow
                  title={t('twoFactor.methodEmailOption')}
                  icon="mail-outline"
                  disabled={loading}
                  onPress={() => onStartTwoFactorSetup('EMAIL')}
                />
                {loading ? <ActivityIndicator color={palette.header} /> : null}
                {cancelButton}
              </>
            ),
          };
        }
        return {
          title: t('twoFactor.enableButton'),
          body: (
            <>
              {twoFactorSetup.method === 'TOTP' ? (
                <>
                  <AppText variant="normalBody" tone="body">
                    {t('twoFactor.setupStep1Totp')}
                  </AppText>
                  {twoFactorSetup.secretKey ? (
                    <View
                      style={[
                        styles.codeBox,
                        { backgroundColor: palette.scnd, borderColor: palette.border },
                      ]}>
                      <AppText variant="smallBody" tone="body">
                        {t('twoFactor.setupSecretLabel')}
                      </AppText>
                      <AppText variant="bigBody" style={styles.mono} selectable>
                        {twoFactorSetup.secretKey}
                      </AppText>
                      <Button
                        label={t('twoFactor.copySecret')}
                        icon="content-copy"
                        variant="outline"
                        size="small"
                        fullWidth={false}
                        style={styles.copySecret}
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
                autoComplete="one-time-code"
                value={twoFactorCode}
                onChangeText={setTwoFactorCode}
                editable={!loading}
                onSubmitEditing={onEnableTwoFactor}
              />
              {feedback}
              <Button
                label={t('twoFactor.confirmEnableButton')}
                loading={loading}
                onPress={onEnableTwoFactor}
              />
              {cancelButton}
            </>
          ),
        };

      case '2fa-disable':
        return {
          title: t('twoFactor.disableTitle'),
          description: t('twoFactor.disableBody'),
          body: (
            <>
              {twoFactorStatus?.method === 'EMAIL' ? (
                <Button
                  label={t('twoFactor.sendEmailCodeButton')}
                  icon="mail-outline"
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
              {feedback}
              <Button
                label={t('twoFactor.confirmDisableButton')}
                variant="danger"
                loading={loading}
                onPress={onDisableTwoFactor}
              />
              {cancelButton}
            </>
          ),
        };

      case '2fa-regen':
        if (recoveryCodes) {
          return {
            title: t('twoFactor.recoveryTitle'),
            description: t('twoFactor.recoveryWarning'),
            body: recoveryCodesView,
          };
        }
        return {
          title: t('twoFactor.regenerateTitle'),
          description: t('twoFactor.regenerateBody'),
          body: (
            <>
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
              {feedback}
              <Button
                label={t('twoFactor.regenerateConfirmButton')}
                loading={loading}
                onPress={onRegenerateRecoveryCodes}
              />
              {cancelButton}
            </>
          ),
        };

      case 'bug-report':
        return {
          title: t('bugReport.title'),
          description: t('bugReport.subtitle'),
          body: (
            <>
              <SegmentedControl
                value={bugReason}
                onChange={setBugReason}
                options={[
                  { key: 'BUG_REPORT', label: t('bugReport.categoryBug') },
                  { key: 'FEEDBACK', label: t('bugReport.categoryFeedback') },
                ]}
              />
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
                icon="send"
                loading={loading}
                onPress={onSubmitBugReport}
              />
              {cancelButton}
            </>
          ),
        };

      default:
        return { body: null };
    }
  };

  const openSheetContent = sheetContent();

  return (
    <Screen scroll contentStyle={styles.screen}>
      <ScreenHeader title={t('settings.title')} />

      <Section label={t('settings.appearanceSection')}>
        <SegmentedControl<ThemeMode>
          value={mode}
          onChange={(next) => void setMode(next)}
          options={[
            { key: 'light', label: t('theme.light') },
            { key: 'dark', label: t('theme.dark') },
            { key: 'oled', label: t('theme.oled') },
          ]}
        />
      </Section>

      <Section label={t('settings.languageSection')}>
        <SegmentedControl<SupportedLanguage>
          value={language}
          onChange={(next) => void setLanguage(next)}
          options={[
            { key: 'de', label: t('language.de') },
            { key: 'en', label: t('language.en') },
          ]}
        />
      </Section>

      <Section label={t('settings.accountSection')}>
        {!signedIn ? (
          <Card>
            <AppText variant="normalBody" tone="body">
              {t('guest.actionRequiredBody')}
            </AppText>
            <Button
              label={t('auth.logIn')}
              size="medium"
              onPress={() => router.push('/(auth)/login')}
            />
            <Button
              label={t('auth.register')}
              variant="outline"
              size="medium"
              onPress={() => router.push('/(auth)/register')}
            />
          </Card>
        ) : (
          <>
            <ListRow
              title={t('settings.changePassword')}
              icon="lock-outline"
              onPress={() => openSheet('password')}
            />
            <ListRow
              title={t('twoFactor.sectionTitle')}
              icon="verified-user"
              subtitle={
                twoFactorStatus?.enabled
                  ? `${t('twoFactor.statusEnabled', { method: twoFactorMethodLabel })} · ${t(
                      'twoFactor.remainingRecoveryCodes',
                      { count: twoFactorStatus.remainingRecoveryCodes },
                    )}`
                  : t('twoFactor.statusDisabled')
              }
              onPress={twoFactorStatus?.enabled ? undefined : () => openSheet('2fa-enable')}
            />
            {twoFactorStatus?.enabled ? (
              <View style={styles.inlineActions}>
                <Button
                  label={t('twoFactor.regenerateCodesButton')}
                  variant="outline"
                  size="small"
                  fullWidth={false}
                  style={styles.inlineAction}
                  onPress={() => openSheet('2fa-regen')}
                />
                <Button
                  label={t('twoFactor.disableButton')}
                  variant="outline"
                  size="small"
                  fullWidth={false}
                  style={styles.inlineAction}
                  onPress={() => openSheet('2fa-disable')}
                />
              </View>
            ) : null}
            <ListRow
              title={t('settings.activeSessions')}
              icon="devices"
              onPress={() => router.push('/sessions' as unknown as Href)}
            />
            <ListRow
              title={t('settings.exportData')}
              icon="download"
              disabled={exportingData}
              trailing={exportingData ? <ActivityIndicator color={palette.header} /> : undefined}
              onPress={() => void onExportData()}
            />
            <ListRow
              title={t('settings.blockedAccounts')}
              icon="block"
              onPress={() => router.push('/blocked-users' as unknown as Href)}
            />
          </>
        )}
      </Section>

      {signedIn ? (
        <Section label={t('settings.notificationsSection')}>
          <View style={[styles.group, { backgroundColor: palette.prim, borderColor: palette.border }]}>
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
          </View>
          <ListRow
            title={t('settings.questReminderTimes')}
            icon="schedule"
            onPress={() => router.push('/reminders' as unknown as Href)}
          />
        </Section>
      ) : null}

      <Section label={t('bugReport.sectionTitle')}>
        <ListRow
          title={t('bugReport.openButton')}
          icon="bug-report"
          onPress={() => {
            if (!requireAuth(t('guest.reasonBugReport'))) return;
            openSheet('bug-report');
          }}
        />
        <ListRow
          title={t('diagnostics.copyButton')}
          icon="content-copy"
          chevron={false}
          onPress={() => void onCopyDiagnostics()}
        />
      </Section>

      <Section label={t('settings.legalSection')}>
        <ListRow
          title={t('settings.termsOfService')}
          icon="description"
          onPress={() => router.push('/legal/agb' as unknown as Href)}
        />
        <ListRow
          title={t('settings.privacyPolicy')}
          icon="privacy-tip"
          onPress={() => router.push('/legal/datenschutz' as unknown as Href)}
        />
        <ListRow
          title={t('settings.imprint')}
          icon="info-outline"
          onPress={() => router.push('/legal/imprint' as unknown as Href)}
        />
      </Section>

      {signedIn ? (
        <Section>
          <ListRow
            title={t('profile.logOut')}
            icon="logout"
            chevron={false}
            onPress={() => openSheet('logout')}
          />
          <ListRow
            title={t('settings.deleteAccount')}
            icon="delete-forever"
            destructive
            chevron={false}
            onPress={() => openSheet('delete')}
          />
        </Section>
      ) : null}

      <Sheet
        visible={sheet !== null}
        onClose={closeSheet}
        dismissible={!loading}
        title={openSheetContent.title}
        description={openSheetContent.description}>
        {openSheetContent.body}
      </Sheet>
    </Screen>
  );
}

function Section({ label, children }: { label?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      {label ? (
        <AppText variant="smallBody" tone="body" style={styles.sectionLabel} accessibilityRole="header">
          {label}
        </AppText>
      ) : null}
      {children}
    </View>
  );
}

function PrefRow({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void | Promise<void>;
  disabled?: boolean;
}) {
  const { palette } = useTheme();

  return (
    <View style={[styles.prefRow, disabled && styles.prefDisabled]}>
      <AppText variant="bigBody" style={styles.prefLabel}>
        {label}
      </AppText>
      <Switch
        accessibilityLabel={label}
        value={value}
        disabled={disabled}
        onValueChange={(next) => {
          void onChange(next);
        }}
        // Monochrome: "on" is the primary-button color, like every other active state.
        trackColor={{ false: palette.scnd, true: palette.primaryButton }}
        thumbColor={value ? palette.primaryButtonText : palette.body}
        ios_backgroundColor={palette.scnd}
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
  },
  sectionLabel: {
    fontFamily: FontFamily.semiBold,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginLeft: Spacing.one,
  },
  group: {
    borderRadius: Radius.field,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  inlineActions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  inlineAction: {
    flex: 1,
  },
  codeBox: {
    borderRadius: Radius.field,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  copySecret: {
    alignSelf: 'flex-start',
  },
  mono: {
    fontVariant: ['tabular-nums'],
    letterSpacing: 1,
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    minHeight: 48,
  },
  prefDisabled: {
    opacity: 0.45,
  },
  prefLabel: {
    flex: 1,
  },
  bugInput: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
});
