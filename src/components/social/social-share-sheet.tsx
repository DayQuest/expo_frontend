import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  buildVideoShareUrl,
  downloadAndShareVideo,
  shareVideoLink,
} from '@/lib/api/download-service';
import { copyToClipboard } from '@/lib/clipboard';
import { useI18n } from '@/lib/i18n';

export type ShareableVideo = {
  uuid: string;
  title?: string;
  username?: string;
  cdnUrl: string;
};

type SocialShareSheetProps = {
  visible: boolean;
  video: ShareableVideo;
  onClose: () => void;
  onToast?: (message: string) => void;
};

export function SocialShareSheet({ visible, video, onClose, onToast }: SocialShareSheetProps) {
  const { palette } = useTheme();
  const { t } = useI18n();
  const [downloading, setDownloading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const shareUrl = buildVideoShareUrl(video.uuid);

  const handleCopy = async () => {
    const ok = await copyToClipboard(shareUrl);
    if (ok) {
      setFeedback(t('share.linkCopied'));
      onToast?.(t('share.linkCopied'));
    }
  };

  const handleShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const res = await shareVideoLink({
        uuid: video.uuid,
        title: video.title,
        username: video.username,
      });
      setFeedback(res.message);
      onToast?.(res.message);
      if (res.ok && res.method !== 'clipboard') {
        onClose();
      }
    } finally {
      setSharing(false);
    }
  };

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const res = await downloadAndShareVideo({
        url: video.cdnUrl,
        title: video.title || 'DayQuest',
        uuid: video.uuid,
      });
      setFeedback(res.message);
      onToast?.(res.message);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: palette.backdrop }]}
        onPress={onClose}>
        <Pressable
          style={[styles.sheet, { backgroundColor: palette.prim }]}
          onPress={(e) => e.stopPropagation()}>
          <AppText variant="mediumHeader">{t('share.sheetTitle')}</AppText>

          <View style={[styles.urlBox, { backgroundColor: palette.scnd }]}>
            <AppText variant="smallBody" tone="body">
              {t('share.linkLabel')}
            </AppText>
            <AppText variant="smallBody" selectable numberOfLines={2}>
              {shareUrl}
            </AppText>
          </View>

          {feedback ? (
            <AppText variant="smallBody" tone="success">
              {feedback}
            </AppText>
          ) : null}

          <Button
            label={t('share.copyLink')}
            icon="content-copy"
            variant="primary"
            size="medium"
            onPress={handleCopy}
          />
          <Button
            label={t('share.shareVia')}
            icon="share"
            variant="outline"
            size="medium"
            loading={sharing}
            onPress={handleShare}
          />
          <Button
            label={downloading ? t('share.downloading') : t('share.downloadVideo')}
            icon="download"
            variant="outline"
            size="medium"
            loading={downloading}
            onPress={handleDownload}
          />
          <Button label={t('common.close')} variant="subtle" size="medium" onPress={onClose} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
  urlBox: {
    borderRadius: Radius.field,
    padding: Spacing.three,
    gap: Spacing.one,
  },
});
