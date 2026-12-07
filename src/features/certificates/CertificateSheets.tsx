// A certificate's detail (contract 10): every field, then the PDF. The super admin also retries the
// extraction and edits the plate and vehicle by hand (CertificateAdminController).
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { Badge, Banner, Button, DetailsBox, ErrorState, LoadingState, Sheet, TextField, useToast } from '@/components/ui';
import { formatBytes, formatDateTime } from '@/lib/format';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { retryCertificate, updateCertificate } from './api';
import { Field } from '@/components/ui/Choices';
import { certificateKeys, refreshCertificates, useCertificate } from './queries';
import { canManageDrive, CERTIFICATE_STATUS, certificateTitle, editFormFrom, editPayload, editProblem, type CertificateDetail, type EditForm } from './rules';

export const openViewer = (c: { id: string; fileName: string }) =>
  router.push({ pathname: '/certificate-viewer', params: { id: c.id, name: c.fileName } });

export function CertificateSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const detail = useCertificate(id);
  const [editing, setEditing] = useState(false);
  const close = () => {
    setEditing(false);
    onClose();
  };
  const title = detail.data ? certificateTitle(detail.data) : 'الشهادة';

  return (
    <Sheet visible={id !== null} title={editing ? `تعديل ${title}` : title} icon={editing ? 'pencil-outline' : 'certificate-outline'} onClose={close}>
      {detail.isPending ? (
        <LoadingState />
      ) : detail.isError ? (
        <ErrorState message={detail.error.message} onRetry={() => void detail.refetch()} />
      ) : editing ? (
        <EditPanel detail={detail.data} onDone={() => setEditing(false)} />
      ) : (
        <Details detail={detail.data} onEdit={() => setEditing(true)} />
      )}
    </Sheet>
  );
}

function Details({ detail: d, onEdit }: { detail: CertificateDetail; onEdit: () => void }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const manage = canManageDrive(useSession((s) => s.session?.user.role));
  const [retrying, setRetrying] = useState(false);
  const status = CERTIFICATE_STATUS[d.status] ?? { label: d.status, tone: 'default' as const };

  const retry = async () => {
    setRetrying(true);
    try {
      await retryCertificate(api(), d.id);
      toast.show('اتضافت للمعالجة من جديد.', 'success');
      void refreshCertificates(queryClient);
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    } finally {
      setRetrying(false);
    }
  };

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        <Badge text={status.label} tone={status.tone} />
        {d.isManuallyEdited ? <Badge text="مُعدلة يدوياً" tone="warning" /> : null}
        {d.hasLocalCopy ? <Badge text="نسخة محلية متاحة" tone="success" /> : null}
        {d.isRemovedFromDrive ? <Badge text="محذوفة من Drive" tone="danger" /> : null}
      </View>
      {d.statusNote ? <Banner tone="warning" message={d.statusNote} /> : null}
      <DetailsBox>
        <Field label="اسم الملف" value={d.fileName} />
        <Field label="اللوحة" value={d.plateDisplay} />
        <Field label="الماركة" value={d.make} />
        <Field label="الموديل" value={d.model} />
        <Field label="اللون" value={d.color} />
        <Field label="المؤجر" value={d.lessor} />
        <Field label="الدفعة" value={d.batchNo} />
        <Field label="تاريخ الإضافة" value={formatDateTime(d.addedAt)} />
        <Field label="تاريخ الإنشاء في Drive" value={d.driveCreatedAt ? formatDateTime(d.driveCreatedAt) : null} />
        <Field label="آخر تعديل في Drive" value={d.driveModifiedAt ? formatDateTime(d.driveModifiedAt) : null} />
        <Field label="تاريخ الاستخراج" value={d.extractedAt ? formatDateTime(d.extractedAt) : null} />
        <Field label="عدد محاولات الاستخراج" value={String(d.extractionAttempts)} />
        <Field label="حجم الملف" value={d.fileSize ? formatBytes(d.fileSize) : null} />
      </DetailsBox>
      <Button label="عرض الشهادة" icon="file-pdf-box" onPress={() => openViewer(d)} fullWidth />
      {manage ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Button label="إعادة المعالجة" icon="refresh" variant="secondary" onPress={() => void retry()} loading={retrying} disabled={d.status === 'Processing'} fullWidth />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="تعديل" icon="pencil-outline" variant="secondary" onPress={onEdit} disabled={d.status === 'Processing'} fullWidth />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function EditPanel({ detail, onDone }: { detail: CertificateDetail; onDone: () => void }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<EditForm>(() => editFormFrom(detail));
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof EditForm) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const save = async () => {
    const invalid = editProblem(form);
    setProblem(invalid);
    if (invalid) return;
    setBusy(true);
    try {
      const saved = await updateCertificate(api(), detail.id, editPayload(form));
      queryClient.setQueryData(certificateKeys.detail(detail.id), saved);
      void refreshCertificates(queryClient);
      toast.show('تم الحفظ.', 'success');
      onDone();
    } catch (error) {
      setProblem(toApiError(error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <TextField label="حروف اللوحة" value={form.plateLetters} onChangeText={set('plateLetters')} hint="من 1 إلى 3 حروف عربية" />
      <TextField label="أرقام اللوحة" value={form.plateDigits} onChangeText={set('plateDigits')} keyboardType="number-pad" ltr />
      <TextField label="الماركة" value={form.make} onChangeText={set('make')} />
      <TextField label="الموديل" value={form.model} onChangeText={set('model')} />
      <TextField label="اللون" value={form.color} onChangeText={set('color')} />
      <TextField label="المؤجر" value={form.lessor} onChangeText={set('lessor')} />
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <Button label="حفظ" icon="content-save-outline" onPress={() => void save()} loading={busy} fullWidth />
      <Button label="إلغاء" variant="ghost" onPress={onDone} disabled={busy} fullWidth />
    </View>
  );
}
