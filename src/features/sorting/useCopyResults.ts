// Copying a whole sort result as text, from the bar of the sorting page and from a card in the history.
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { useToast } from '@/components/ui';
import { formatNumber } from '@/lib/format';

import { getResults, resultsCopyText } from './results';
import type { ReferralJob } from './rules';

const NOTHING = 'هذه العملية لا تحتوي على لوحات مطابقة لنسخها.';

export function useCopyResults() {
  const toast = useToast();
  /** The job being copied. */
  const [copyingId, setCopyingId] = useState<string | null>(null);

  const copy = async (job: ReferralJob) => {
    if (copyingId) return;
    if (job.status === 'Processing') return toast.show('الفرز لا يزال قيد المعالجة. انتظر حتى يكتمل لنسخ النتائج.', 'warning');
    if (!job.matchedPlatesCount) return toast.show(NOTHING, 'warning');
    setCopyingId(job.id);
    try {
      const results = await getResults(api(), job.id);
      const rows = results.groups.reduce((sum, g) => sum + g.rows.length, 0);
      if (!rows) return toast.show(NOTHING, 'warning');
      await Clipboard.setStringAsync(resultsCopyText(results));
      toast.show(`تم نسخ جميع نتائج الفرز (${formatNumber(rows)} مطابقة).`, 'success');
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    } finally {
      setCopyingId(null);
    }
  };

  return { copy, copyingId };
}
