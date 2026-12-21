// "ملف الإحالة" (contract 8.3), as in the first app: pick a file (or take one opened from another app),
// its password when locked, the sheets to sort, each sheet's plate column, the referral columns to keep.
import { useRef, useState } from 'react';
import { Pressable, View, type TextInputInstance } from 'react-native';

import { AppText, Banner, Button, Card, Chip, Icon, IconButton, ProgressBar, SelectField, Spinner } from '@/components/ui';
import { formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';

import { ColumnPicker } from './ColumnPicker';
import { PasswordRow } from './PasswordRow';
import { FILTER_TYPES, REFERRAL_EXTENSIONS, type SheetInfo } from './rules';
import { useIncomingFile } from './store';
import { PASSWORD_NEEDED, PASSWORD_WRONG, type SortForm } from './useSortForm';

const headerName = (sheet: SheetInfo, index: number) => sheet.headers[index]?.trim() || `عمود ${index + 1}`;

export function ReferralFileCard({ form }: { form: SortForm }) {
  const { colors, radius, spacing } = useTheme();
  const incoming = useIncomingFile((s) => s.uri);
  const passwordField = useRef<TextInputInstance>(null);
  const { file, locked, sheets, reading } = form;
  const uploading = form.starting === 'file';

  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ padding: 5, borderRadius: 8, backgroundColor: colors.dangerSoft }}>
          <Icon name="file-document-outline" size={20} color="danger" />
        </View>
        <AppText weight="bold" accessibilityRole="header">
          ملف الإحالة
        </AppText>
      </View>

      {incoming ? (
        <Banner
          tone="info"
          message="فُتح ملف إحالة من تطبيق آخر."
          // Not while another file is read or uploaded: both would write the same choices.
          action={form.busy ? undefined : { label: 'استخدام الملف', onPress: () => void form.takeIncoming(incoming) }}
          onDismiss={() => useIncomingFile.getState().clear()}
        />
      ) : null}

      {file ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="اضغط لرفع ملف الإحالة"
          accessibilityHint="Excel أو CSV"
          accessibilityState={{ disabled: form.busy }}
          disabled={form.busy}
          onPress={() => void form.pickFile()}
          style={({ pressed }) => ({
            alignItems: 'center',
            gap: spacing.xs,
            paddingVertical: spacing.xl,
            paddingHorizontal: spacing.lg,
            borderRadius: radius.md,
            borderWidth: 1.5,
            borderColor: `${colors.danger}40`,
            backgroundColor: pressed ? colors.dangerSoft : colors.inset,
          })}
        >
          <Icon name="magnify" size={36} color="teal" />
          <AppText weight="bold">الإحالة</AppText>
          <AppText variant="caption" color="textMuted" style={{ writingDirection: 'ltr' }}>
            {REFERRAL_EXTENSIONS.join(' • ')}
          </AppText>
          <AppText variant="label" weight="bold" color="danger">
            اضغط لرفع ملف الإحالة
          </AppText>
        </Pressable>
      )}

      <PasswordRow
        ref={passwordField}
        label="كلمة مرور ملف الإحالة"
        value={form.password}
        onChange={form.setPassword}
        onConfirm={form.confirmPassword}
        error={locked === 'wrong' ? PASSWORD_WRONG : null}
        disabled={form.busy}
      />

      {file ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            padding: spacing.md,
            borderRadius: radius.md,
            borderWidth: 1.2,
            borderColor: `${locked ? colors.danger : colors.primary}66`,
            backgroundColor: locked ? colors.dangerSoft : colors.primarySoft,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={locked ? `${file.name}: ${PASSWORD_NEEDED}` : `تغيير الملف: ${file.name}`}
            disabled={form.busy}
            onPress={() => (locked ? passwordField.current?.focus() : void form.pickFile())}
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
          >
            <Icon name={locked ? 'lock-outline' : 'file'} size={22} color={locked ? 'danger' : 'primary'} />
            <View style={{ flex: 1 }}>
              <AppText variant="label" weight="bold" color={locked ? 'danger' : 'primary'} numberOfLines={1}>
                {file.name}
              </AppText>
              <AppText variant="caption" weight={locked ? 'semibold' : 'regular'} color={locked ? 'danger' : 'textMuted'}>
                {locked ? PASSWORD_NEEDED : 'اضغط هنا لاختيار ملف آخر'}
              </AppText>
            </View>
          </Pressable>
          {uploading ? null : (
            <IconButton
              icon="close"
              label="إزالة ملف الإحالة"
              onPress={() => {
                tick.light();
                form.dropFile();
              }}
            />
          )}
        </View>
      ) : null}

      {reading ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Spinner size={26} />
          <AppText variant="label" color="textMuted" style={{ flex: 1 }}>
            جارٍ قراءة أوراق الملف وأعمدته…
          </AppText>
        </View>
      ) : null}
      {form.problem?.source === 'file' ? (
        <Banner
          tone="danger"
          message={form.problem.text}
          action={file && !sheets && !form.busy ? { label: 'إعادة الفحص', onPress: form.confirmPassword } : undefined}
        />
      ) : null}

      {file && sheets ? <SheetSetup form={form} sheets={sheets} /> : null}

      {file ? (
        uploading ? (
          <ProgressBar label="جارٍ رفع ملف الإحالة…" fraction={form.progress} onCancel={form.cancelUpload} />
        ) : (
          <Button
            label={`بدء فرز الإحالة (${FILTER_TYPES.find((f) => f.value === form.filterType)!.label})`}
            icon="play"
            onPress={() => void form.startFile()}
            disabled={!form.fileReady}
            fullWidth
          />
        )
      ) : null}
    </Card>
  );
}

/** Which sheets, and which column of each holds the plate. */
function SheetSetup({ form, sheets }: { form: SortForm; sheets: SheetInfo[] }) {
  const { colors, radius, spacing } = useTheme();
  const { choices, setChoices } = form;
  const [picking, setPicking] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(true);
  const chosen = sheets.filter((s) => choices.selected.includes(s.index));
  const all = chosen.length === sheets.length;
  const first = chosen[0] ?? sheets[0]!;
  const suggested = new Set(
    chosen.flatMap(({ suggestions: s }) => [s.colorColumnHeader, s.vehicleTypeColumnHeader, s.modelColumnHeader]).map((h) => h?.trim()),
  );

  const toggleSheet = (index: number) =>
    setChoices((c) => ({ ...c, selected: c.selected.includes(index) ? c.selected.filter((i) => i !== index) : [...c.selected, index] }));

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1.2, borderColor: `${colors.primary}66`, backgroundColor: colors.inset }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Icon name="cogs" size={20} color="primary" />
          <AppText variant="label" weight="bold" style={{ flex: 1 }}>
            إعداد الأوراق وعمود اللوحة (مطلوب)
          </AppText>
        </View>
        <View style={{ padding: spacing.sm, borderRadius: radius.sm, backgroundColor: colors.primarySoft }}>
          <AppText variant="caption" weight="bold" color="primary" align="center">
            {`تم الكشف: ${headerName(first, choices.plateColumn[first.index] ?? 0)} • ${formatNumber(sheets.length)} ورقة عمل`}
          </AppText>
        </View>
      </View>

      <Heading title="أوراق Excel المطلوب فرزها" about={sheets.length > 1 ? 'اختر جميع الأوراق أو حدّد أوراقاً من القائمة.' : 'ورقة واحدة في الملف، وستُفرز تلقائياً.'} />
      {sheets.length > 1 ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <AppText variant="label" weight="semibold" color="textMuted">
              {all ? `جميع الأوراق (${formatNumber(sheets.length)})` : `أوراق محددة (${formatNumber(chosen.length)})`}
            </AppText>
            <Button
              label={picking ? 'جميع الأوراق' : 'تحديد أوراق'}
              size="sm"
              variant="ghost"
              onPress={() => {
                if (picking) setChoices((c) => ({ ...c, selected: sheets.map((s) => s.index) }));
                setPicking(!picking);
              }}
            />
          </View>
          {picking ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {sheets.map((s) => (
                <Chip
                  key={s.index}
                  label={`${s.name} (${formatNumber(s.rowCount)} صف)`}
                  selected={choices.selected.includes(s.index)}
                  onPress={() => toggleSheet(s.index)}
                />
              ))}
            </View>
          ) : null}
          {chosen.length ? null : <Banner tone="warning" message="اختر ورقة واحدة على الأقل." />}
        </>
      ) : (
        <AppText variant="label" weight="semibold">{`${first.name} (${formatNumber(first.rowCount)} صف)`}</AppText>
      )}

      {chosen.length ? (
        <>
          <Heading title="عمود اللوحات لكل ورقة" about="تأكد من اختيار عمود رقم اللوحة الصحيح في كل ورقة قبل بدء الفرز." />
          {chosen.map((s) => (
            <SelectField
              key={s.index}
              label={sheets.length > 1 ? `عمود اللوحات في «${s.name}»` : 'عمود اللوحات في الإحالة'}
              value={choices.plateColumn[s.index] ?? 0}
              options={s.headers.map((_, i) => ({
                value: i,
                label: `[${i + 1}] ${headerName(s, i)}`,
                hint: i === s.suggestions.plateColumnIndex ? 'العمود المقترح' : undefined,
              }))}
              onChange={(column) => setChoices((c) => ({ ...c, plateColumn: { ...c.plateColumn, [s.index]: column } }))}
              disabled={form.busy}
            />
          ))}
          <ColumnPicker
            title="أعمدة الإحالة (اختياري)"
            columns={form.referralOptions.map((o) => ({ value: o, label: o, suggested: suggested.has(o) }))}
            selected={choices.referralColumns}
            onChange={(referralColumns) => setChoices((c) => ({ ...c, referralColumns }))}
            open={columnsOpen}
            onToggle={() => setColumnsOpen((o) => !o)}
            empty="لا توجد أعمدة إضافية بعد استبعاد عمود اللوحة."
          />
        </>
      ) : null}
    </View>
  );
}

function Heading({ title, about }: { title: string; about: string }) {
  return (
    <View>
      <AppText variant="label" weight="bold" accessibilityRole="header">
        {title}
      </AppText>
      <AppText variant="caption" color="textMuted">
        {about}
      </AppText>
    </View>
  );
}
