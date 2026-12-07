// The certificate's PDF (contract 10): downloaded once from `.../view` into the cache, then shown
// page by page; the same file is saved to the phone or shared (`.../download` sends the same bytes).
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import Pdf from 'react-native-pdf';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Button, ErrorState, useToast } from '@/components/ui';
import { downloadTarget, fileNameOf } from '@/features/files/pick';
import { MIME, saveToDevice, shareFile } from '@/lib/files';
import { formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { downloadCertificatePdf } from './api';
import { pdfFileName } from './rules';

export function CertificateViewer({ id, name }: { id: string; name: string }) {
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const [attempt, setAttempt] = useState(0);
  const [uri, setUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    downloadCertificatePdf(api(), id, downloadTarget(pdfFileName(name)), controller.signal).then(setUri, (e: unknown) => {
      const apiError = toApiError(e);
      if (apiError.kind !== 'cancelled') setError(apiError.message);
    });
    return () => controller.abort();
  }, [id, name, attempt]);

  const retry = () => {
    setError(null);
    setUri(null);
    setAttempt((n) => n + 1);
  };

  if (error) return <ErrorState message={error} onRetry={retry} />;
  if (!uri)
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
        <ActivityIndicator size="large" color={colors.primary} />
        <AppText>جارٍ تنزيل الشهادة…</AppText>
      </View>
    );

  const save = async () => {
    const result = await saveToDevice(uri, fileNameOf(uri), MIME.pdf).catch(() => 'failed' as const);
    if (result === 'saved') toast.show('تم حفظ الملف.', 'success');
    else if (result === 'failed') toast.show('تعذّر حفظ الملف. جرّب المشاركة.', 'error');
  };

  const share = async () => {
    try {
      await shareFile(uri, MIME.pdf);
    } catch {
      toast.show('تعذّرت مشاركة الملف. جرّب الحفظ على الهاتف.', 'error');
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Pdf
        source={{ uri }}
        page={page}
        style={{ flex: 1, backgroundColor: colors.background }}
        onLoadComplete={(count) => setPages(count)}
        onPageChanged={(current) => setPage(current)}
        onError={(e) => setError(toApiError(e).message)}
        trustAllCerts={false}
      />
      <View style={{ padding: spacing.md, gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
          <Button label="الصفحة السابقة" icon="chevron-right" size="sm" variant="secondary" disabled={page <= 1} onPress={() => setPage((p) => Math.max(1, p - 1))} />
          <AppText variant="label">{pages ? `صفحة ${formatNumber(page)} من ${formatNumber(pages)}` : '…'}</AppText>
          <Button label="الصفحة التالية" icon="chevron-left" size="sm" variant="secondary" disabled={!pages || page >= pages} onPress={() => setPage((p) => Math.min(pages, p + 1))} />
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Button label="حفظ على الهاتف" icon="content-save-outline" onPress={() => void save()} fullWidth />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="مشاركة" icon="share-variant" variant="secondary" onPress={() => void share()} fullWidth />
          </View>
        </View>
      </View>
    </View>
  );
}
