// A push message from the super admin to every phone with notifications on (contract 14), in the first app's look:
// written beside a preview, then looked at once more before it goes. Both in one sheet, as iOS shows one popup at
// a time.
import { useState } from 'react';
import { View } from 'react-native';

import { api } from '@/api';
import { ApiError, toApiError } from '@/api/errors';
import { AppText, Badge, Banner, Button, IconTile, Sheet, TextField } from '@/components/ui';
import { formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { broadcast } from './api';
import { SheetButtons, useSave } from './panels';
import { broadcastFrom, BROADCAST_MESSAGE, BROADCAST_TITLE, type Broadcast } from './rules';

/** The title the server gives a message without one. */
const SERVER_TITLE = 'CarFind';

/** Every request goes out to everyone, so a lost answer must not lead to a second one. */
async function sendOnce(body: Broadcast) {
  try {
    await broadcast(api(), body);
  } catch (error) {
    const known = toApiError(error);
    if (known.kind !== 'timeout') throw known;
    throw new ApiError({ kind: 'timeout', message: 'لم يصل رد الخادم في الوقت المحدد. ربما أُرسل الإشعار، فتأكد من وصوله إلى هاتف قبل إرساله من جديد.' });
  }
}

export function BroadcastSheet({ onClose }: { onClose: () => void }) {
  const { busy, problem, setProblem, save } = useSave();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [ready, setReady] = useState<Broadcast | null>(null);

  const review = () => {
    const result = broadcastFrom(title, message);
    if ('problem' in result) return setProblem(result.problem);
    setProblem(null);
    setReady(result.body);
  };

  return (
    <Sheet
      visible
      title={ready ? 'تأكيد إرسال الإشعار للجميع' : 'إرسال إشعار عام للجميع'}
      subtitle={ready ? 'لا يمكن التراجع بعد الإرسال' : 'يصل إلى كل من فعّل الإشعارات على هاتفه'}
      icon="bullhorn"
      onClose={busy ? () => undefined : onClose}
    >
      {ready ? (
        <>
          <AppText variant="label" color="textMuted">
            يُرسل هذا الإشعار فوراً إلى هواتف جميع المستخدمين التي فُعّلت عليها الإشعارات. هل تريد المتابعة؟
          </AppText>
          <Preview title={ready.title ?? ''} message={ready.message} />
          {problem ? <Banner tone="danger" message={problem} /> : null}
          <SheetButtons
            label="إرسال الآن"
            icon="send"
            cancelLabel="مراجعة"
            busy={busy}
            onSave={() => void save(() => sendOnce(ready), 'الإشعار في طريقه إلى المستخدمين.', onClose)}
            onCancel={() => {
              setProblem(null);
              setReady(null);
            }}
          />
        </>
      ) : (
        <>
          <Preview title={title.trim()} message={message.trim()} />
          <TextField
            label="عنوان الإشعار (اختياري)"
            icon="format-title"
            placeholder={`بدون عنوان يظهر اسم التطبيق (${SERVER_TITLE})`}
            value={title}
            onChangeText={setTitle}
            maxLength={BROADCAST_TITLE}
            hint={`${formatNumber(title.length)} / ${formatNumber(BROADCAST_TITLE)}`}
          />
          <TextField
            label="نص الإشعار"
            placeholder="اكتب الرسالة التي ستصل لجميع المستخدمين"
            value={message}
            onChangeText={(v) => {
              setMessage(v);
              setProblem(null);
            }}
            maxLength={BROADCAST_MESSAGE}
            multiline
            boxHeight={112}
            hint={`${formatNumber(message.length)} / ${formatNumber(BROADCAST_MESSAGE)}`}
            error={problem}
          />
          <Button label="إرسال الإشعار للجميع" icon="send" onPress={review} fullWidth />
        </>
      )}
    </Sheet>
  );
}

/** The message as a phone will show it. */
function Preview({ title, message }: { title: string; message: string }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: `${colors.primary}40`,
        backgroundColor: colors.inset,
      }}
    >
      <IconTile name="bell-ring" size={38} />
      <View style={{ flex: 1, gap: spacing.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="label" weight="bold" numberOfLines={1} style={{ flexShrink: 1 }}>
            {title || SERVER_TITLE}
          </AppText>
          {title ? null : <Badge text="افتراضي" tone="primary" />}
          <AppText variant="caption" color="textMuted" style={{ marginStart: 'auto' }}>
            معاينة
          </AppText>
        </View>
        <AppText variant="caption" color={message ? 'text' : 'textMuted'} numberOfLines={6}>
          {message || 'اكتب نص الإشعار ليظهر هنا كما سيصل إلى الهواتف.'}
        </AppText>
      </View>
    </View>
  );
}
