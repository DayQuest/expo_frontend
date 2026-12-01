import { REPORT_API_URL } from '@/constants/api';
import { apiRequestOk } from '@/lib/api/client';
import { logger } from '@/lib/logger';

export type BugReportReason = 'BUG_REPORT' | 'FEEDBACK';

export const ReportService = {
  async submitBugReport(opts: {
    description: string;
    reason?: BugReportReason;
  }): Promise<boolean> {
    const trimmed = opts.description.trim();
    if (!trimmed) return false;

    const ok = await apiRequestOk(REPORT_API_URL, {
      method: 'POST',
      body: {
        description: trimmed,
        entityId: null,
        type: 'BUG',
        reason: opts.reason ?? 'BUG_REPORT',
      },
      expectStatus: [200, 201],
    });

    if (ok) {
      logger.info('report', 'Bug report submitted', { reason: opts.reason ?? 'BUG_REPORT' });
    } else {
      logger.warn('report', 'Bug report submission failed');
    }
    return ok;
  },

  async reportComment(commentUuid: string, reason: string): Promise<boolean> {
    const trimmed = reason.trim();
    if (!commentUuid || !trimmed) return false;
    return apiRequestOk(REPORT_API_URL, {
      method: 'POST',
      body: {
        description: trimmed,
        entityId: commentUuid,
        type: 'COMMENT',
        reason: 'OTHER',
      },
      expectStatus: [200, 201],
    });
  },
};
