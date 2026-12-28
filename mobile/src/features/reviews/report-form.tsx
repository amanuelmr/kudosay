import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ApiError } from '@/api/client';
import { Button } from '@/components/button';
import { FormScreen } from '@/components/form-screen';
import { RadioList } from '@/components/radio-list';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { MAX_REPORT_DETAILS, type ReportReason, type useReportReview } from '@/features/reviews/report-queries';
import { ReviewStatus, ReviewStatusText } from '@/features/reviews/review-status';
import { successFeedback } from '@/lib/haptics';

export type ReportFormProps = {
  report: ReturnType<typeof useReportReview>;
  reasons: ReportReason[];
  /** Where the wording that names the subject lives: heading, body, already and reasons. */
  copy: 'report' | 'report.place';
  /** Holds sending back until the subject is known. */
  disabled?: boolean;
};

/** Picks a reason, sends the report and says how it went. */
export function ReportForm({ report, reasons, copy, disabled }: ReportFormProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [reason, setReason] = useState<ReportReason>();
  const [details, setDetails] = useState('');
  const screenOptions = { headerShadowVisible: false, headerStyle: { backgroundColor: theme.background } };

  if (report.isSuccess) {
    return (
      <>
        <Stack.Screen options={{ ...screenOptions, headerBackVisible: false }} />
        <ReviewStatus
          icon="check"
          tone="done"
          title={t('report.sentTitle')}
          actions={<Button title={t('common.done')} onPress={() => router.back()} />}>
          <ReviewStatusText>{t('report.sent')}</ReviewStatusText>
        </ReviewStatus>
      </>
    );
  }

  const error = report.error
    ? report.error instanceof ApiError && report.error.status === 409
      ? t(`${copy}.already`)
      : report.error instanceof ApiError && report.error.status === 429
        ? t('report.rateLimited')
        : t('errors.generic')
    : undefined;

  return (
    <>
      <Stack.Screen options={screenOptions} />
      <FormScreen
        error={error}
        footer={
          <Button
            title={t('report.submit')}
            icon="flag"
            disabled={disabled || !reason}
            loading={report.isPending}
            onPress={() =>
              !disabled && reason && report.mutate({ reason, details }, { onSuccess: () => successFeedback() })
            }
            style={styles.submit}
          />
        }>
        <View style={styles.container}>
          <View style={styles.heading}>
            <ThemedText type="subtitle" accessibilityRole="header">
              {t(`${copy}.heading`)}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {t(`${copy}.body`)}
            </ThemedText>
          </View>

          <RadioList
            label={t('report.reasonLabel')}
            options={reasons.map((value) => ({ value, label: t(`${copy}.reasons.${value}`) }))}
            value={reason}
            onChange={setReason}
          />

          <TextField
            label={t('report.detailsLabel')}
            value={details}
            onChangeText={setDetails}
            placeholder={t('report.detailsPlaceholder')}
            multiline
            maxLength={MAX_REPORT_DETAILS}
            textAlignVertical="top"
            style={styles.details}
          />
        </View>
      </FormScreen>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.four,
  },
  heading: {
    gap: Spacing.one,
  },
  details: {
    minHeight: 120,
    maxHeight: 220,
  },
  submit: {
    flex: 1,
  },
});
