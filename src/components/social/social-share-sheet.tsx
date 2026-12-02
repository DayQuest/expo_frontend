import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { ListRow } from '@/components/ui/list-row';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/ui/toast';
import { IconButton } from '@/components/ui/touchable';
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
  /** Optional override; defaults to the app-wide toast. */
  onToast?: (message: string) => void;
};

export function SocialShareSheet({ visible, video, onClose, onToast }: SocialShareSheetProps) {
  const { palette } = useTheme();
  const { t } = useI18n();
  const toast = useToast();
  const notify = onToast ?? toast.show;
  const [downloading, setDownloading] = useState(false);
  const [sharing, setSharing] = useState(false);

  const shareUrl = buildVideoShareUrl(video.uuid);

  const handleCopy = async () => {
    const ok = await copyToClipboard(shareUrl);
    if (ok) notify(t('share.linkCopied'));
    else toast.error();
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
      notify(res.message);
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
      notify(res.message);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t('share.sheetTitle')}>
      <View style={[styles.urlBox, { backgroundColor: palette.scnd, borderColor: palette.border }]}>
        <View style={styles.urlText}>
          <AppText variant="smallBody" tone="body">
            {t('share.linkLabel')}
          </AppText>
          <AppText variant="normalBody" selectable numberOfLines={1}>
            {shareUrl}
          </AppText>
        </View>
        <IconButton
          icon="content-copy"
          size={20}
          accessibilityLabel={t('share.copyLink')}
          onPress={handleCopy}
        />
      </View>

      <ListRow
        title={t('share.shareVia')}
        icon="ios-share"
        chevron={false}
        disabled={sharing}
        onPress={handleShare}
      />
      <ListRow
        title={downloading ? t('share.downloading') : t('share.downloadVideo')}
        icon="download"
        chevron={false}
        disabled={downloading}
        onPress={handleDownload}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  urlBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radius.field,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.one,
    paddingVertical: Spacing.two,
  },
  urlText: {
    flex: 1,
    gap: Spacing.half,
  },
});
