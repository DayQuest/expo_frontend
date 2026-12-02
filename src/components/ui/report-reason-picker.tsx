import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { TextField } from '@/components/ui/text-field';
import { Touchable } from '@/components/ui/touchable';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n, type TranslationKey } from '@/lib/i18n';

export const REPORT_CATEGORIES = [
  'spam',
  'harassment',
  'nudity',
  'violence',
  'dangerous',
  'other',
] as const;

export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export type ReportDraft = {
  category: ReportCategory | null;
  details: string;
};

export const EMPTY_REPORT: ReportDraft = { category: null, details: '' };

const LABEL_KEYS: Record<ReportCategory, TranslationKey> = {
  spam: 'report.categorySpam',
  harassment: 'report.categoryHarassment',
  nudity: 'report.categoryNudity',
  violence: 'report.categoryViolence',
  dangerous: 'report.categoryDangerous',
  other: 'report.categoryOther',
};

/** A category is required; "other" also needs a few words so moderators know what to look for. */
export function isReportReady(draft: ReportDraft): boolean {
  if (!draft.category) return false;
  if (draft.category === 'other') return draft.details.trim().length > 0;
  return true;
}

/**
 * The reason string sent to the backend. The machine-readable category leads
 * ("[harassment] …") so moderation can group reports without parsing prose.
 */
export function reportReasonText(draft: ReportDraft): string {
  const details = draft.details.trim();
  const tag = `[${draft.category ?? 'other'}]`;
  return details ? `${tag} ${details}` : tag;
}

type Props = {
  value: ReportDraft;
  onChange: (next: ReportDraft) => void;
  disabled?: boolean;
};

/** Tap-to-pick report reasons plus an optional detail field. */
export function ReportReasonPicker({ value, onChange, disabled }: Props) {
  const { palette } = useTheme();
  const { t } = useI18n();
  const detailsRequired = value.category === 'other';

  return (
    <View style={styles.root}>
      <View style={styles.chips} accessibilityRole="radiogroup">
        {REPORT_CATEGORIES.map((category) => {
          const selected = value.category === category;
          return (
            <Touchable
              key={category}
              disabled={disabled}
              haptic="light"
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled }}
              aria-checked={selected}
              onPress={() => onChange({ ...value, category })}
              style={[
                styles.chip,
                {
                  backgroundColor: selected ? palette.primaryButton : 'transparent',
                  borderColor: selected ? palette.primaryButton : palette.border,
                },
              ]}>
              <AppText
                variant="normalBody"
                style={{ color: selected ? palette.primaryButtonText : palette.header }}>
                {t(LABEL_KEYS[category])}
              </AppText>
            </Touchable>
          );
        })}
      </View>
      <TextField
        label={detailsRequired ? t('report.detailsRequired') : t('report.detailsOptional')}
        value={value.details}
        onChangeText={(details) => onChange({ ...value, details })}
        editable={!disabled}
        multiline
        maxLength={500}
        style={styles.details}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: Spacing.three,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    minHeight: 40,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth * 2,
    justifyContent: 'center',
  },
  details: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
});
