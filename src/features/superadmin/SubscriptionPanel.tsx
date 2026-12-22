// The subscription of an account (contract 13), the first app's sheet: where it stands, then quick months, an exact
// day and time picked from a calendar, or no end; the new end shows before it is saved.
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { api } from '@/api';
import { AppText, Banner, Button, Choices, Icon, IconButton, type IconName } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { toneColors, useTheme } from '@/theme';

import { setSubscription, type AccountKind } from './api';
import { useSave } from './panels';
import { atTime, exactDateProblem, monthDays, monthsLabel, QUICK_MONTHS, subscriptionPreview, subscriptionState, subscriptionText, type ClockTime } from './rules';

type Mode = 'months' | 'date' | 'unlimited';

const STATE_LOOK: Record<ReturnType<typeof subscriptionState>['kind'], { tone: 'success' | 'warning' | 'danger'; icon: IconName }> = {
  unlimited: { tone: 'success', icon: 'infinity' },
  active: { tone: 'success', icon: 'check-circle-outline' },
  endingSoon: { tone: 'warning', icon: 'timer-sand' },
  expired: { tone: 'danger', icon: 'alert-circle-outline' },
};

export function SubscriptionPanel({ kind, account, onDone }: { kind: AccountKind; account: { id: string; subscriptionExpiresAt: string | null }; onDone: () => void }) {
  const { colors, radius, spacing } = useTheme();
  const { busy, problem, setProblem, save } = useSave();
  const [now] = useState(() => new Date());
  const [mode, setMode] = useState<Mode>('months');
  const [months, setMonths] = useState(1);
  const [day, setDay] = useState(() => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const [time, setTime] = useState<ClockTime>({ hour: 11, minute: 59, pm: true });

  const state = subscriptionState(account.subscriptionExpiresAt, now);
  const look = STATE_LOOK[state.kind];
  const { strong, soft } = toneColors(colors, look.tone);
  const exact = atTime(day, time);
  const preview = mode === 'unlimited' ? null : mode === 'months' ? subscriptionPreview(account.subscriptionExpiresAt, months, now) : exact;

  const submit = () => {
    const invalid = mode === 'date' ? exactDateProblem(exact, new Date()) : null;
    if (invalid) return setProblem(invalid);
    const body = mode === 'months' ? { months } : mode === 'unlimited' ? ({ unlimited: true } as const) : { expiresAt: exact.toISOString() };
    void save(() => setSubscription(api(), kind, account.id, body), 'تم تحديث الاشتراك.', onDone);
  };

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: `${strong}66`, backgroundColor: soft }}>
        <Icon name={look.icon} size={22} color={look.tone} />
        <View style={{ flex: 1 }}>
          <AppText variant="caption" color="textMuted">
            حالة الاشتراك الحالية:
          </AppText>
          <AppText variant="label" weight="bold" color={look.tone}>
            {subscriptionText(account.subscriptionExpiresAt, now)}
          </AppText>
        </View>
      </View>

      <Choices<Mode>
        role="radio"
        options={[
          ['months', 'أشهر سريعة', 'lightning-bolt'],
          ['date', 'تاريخ محدد', 'calendar'],
          ['unlimited', 'غير محدود', 'infinity'],
        ]}
        value={mode}
        onChange={(m) => {
          setMode(m);
          setProblem(null);
        }}
      />
      {mode === 'months' ? (
        <Choices role="radio" options={QUICK_MONTHS.map((n) => [n, monthsLabel(n)] as const)} value={months} onChange={setMonths} />
      ) : mode === 'date' ? (
        <>
          <Calendar value={day} from={now} onChange={setDay} />
          <Clock value={time} onChange={setTime} />
        </>
      ) : (
        <Banner tone="success" message="يعمل الحساب بلا تاريخ انتهاء، حتى توقفه بنفسك." />
      )}

      <View
        style={{
          gap: spacing.xs,
          padding: spacing.md,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: `${colors.teal}80`,
          backgroundColor: colors.tealSoft,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Icon name="eye" size={18} color="teal" />
          <AppText variant="label" weight="bold">
            تاريخ الانتهاء الجديد:
          </AppText>
        </View>
        <AppText weight="bold" color="teal">
          {preview ? formatDateTime(preview) : 'بلا انتهاء (دائم)'}
        </AppText>
        {mode === 'months' ? (
          <AppText variant="caption" color="textMuted">
            {state.kind === 'active' || state.kind === 'endingSoon' ? 'يمتد من تاريخ الانتهاء الحالي.' : 'يبدأ من الآن.'}
          </AppText>
        ) : null}
      </View>

      {problem ? <Banner tone="danger" message={problem} /> : null}
      <Button label="تأكيد وحفظ فترة الاشتراك" icon="check-circle" variant="teal" onPress={submit} loading={busy} fullWidth />
    </>
  );
}

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const WEEK = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'];

/** One month at a time; the days before `from` cannot be picked. */
function Calendar({ value, from, onChange }: { value: Date; from: Date; onChange: (day: Date) => void }) {
  const { colors, radius, spacing } = useTheme();
  const [shown, setShown] = useState({ year: value.getFullYear(), month: value.getMonth() });
  const first = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const move = (by: number) => {
    const to = new Date(shown.year, shown.month + by, 1);
    setShown({ year: to.getFullYear(), month: to.getMonth() });
  };
  const isFirstMonth = shown.year === from.getFullYear() && shown.month === from.getMonth();

  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.inset }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <IconButton icon="chevron-right" label="الشهر السابق" disabled={isFirstMonth} onPress={() => move(-1)} />
        <AppText weight="bold">{`${MONTHS[shown.month]} ${shown.year}`}</AppText>
        <IconButton icon="chevron-left" label="الشهر التالي" onPress={() => move(1)} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {WEEK.map((d) => (
          <View key={d} style={{ width: `${100 / 7}%`, alignItems: 'center', paddingVertical: spacing.xs }}>
            <AppText variant="caption" weight="bold" color="textMuted">
              {d}
            </AppText>
          </View>
        ))}
        {monthDays(shown.year, shown.month).map((d, i) => {
          if (d === null) return <View key={`before${i}`} style={{ width: `${100 / 7}%` }} />;
          const date = new Date(shown.year, shown.month, d);
          const past = date < first;
          const selected = date.toDateString() === value.toDateString();
          return (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityLabel={`${d} ${MONTHS[shown.month]} ${shown.year}`}
              accessibilityState={{ selected, disabled: past }}
              disabled={past}
              onPress={() => {
                tick.selection();
                onChange(date);
              }}
              style={{ width: `${100 / 7}%`, alignItems: 'center', paddingVertical: spacing.xxs }}
            >
              <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? colors.primary : undefined }}>
                <AppText variant="label" weight={selected ? 'bold' : 'regular'} color={selected ? 'textOnPrimary' : past ? 'textSubtle' : 'text'} style={{ opacity: past ? 0.5 : 1 }}>
                  {d}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const MINUTE_STEP = 5;
const pad = (n: number) => String(n).padStart(2, '0');

/** Hour and minute with plus and minus, and morning or evening. */
function Clock({ value, onChange }: { value: ClockTime; onChange: (time: ClockTime) => void }) {
  const { colors, radius, spacing } = useTheme();
  const hour = (by: number) => onChange({ ...value, hour: ((value.hour - 1 + by + 12) % 12) + 1 });
  // From 59 the steps land on the fives.
  const minute = (by: 1 | -1) => {
    const step = by > 0 ? Math.floor(value.minute / MINUTE_STEP) + 1 : Math.ceil(value.minute / MINUTE_STEP) - 1;
    onChange({ ...value, minute: (step * MINUTE_STEP + 60) % 60 });
  };
  const part = (label: string, shown: string, step: (by: 1 | -1) => void) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
      <IconButton icon="minus" label={`${label} أقل`} onPress={() => step(-1)} />
      <AppText variant="title" weight="bold" align="center" accessibilityLabel={`${label}: ${shown}`} style={{ minWidth: 34 }}>
        {shown}
      </AppText>
      <IconButton icon="plus" label={`${label} أكثر`} onPress={() => step(1)} />
    </View>
  );
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.inset }}>
      {/* A clock reads hour first from the left, in Arabic too. */}
      <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-around', gap: spacing.sm }}>
        {part('الساعة', pad(value.hour), hour)}
        {part('الدقيقة', pad(value.minute), minute)}
      </View>
      <Choices
        role="radio"
        options={[
          ['am', 'صباحاً'],
          ['pm', 'مساءً'],
        ]}
        value={value.pm ? 'pm' : 'am'}
        onChange={(v) => onChange({ ...value, pm: v === 'pm' })}
      />
    </View>
  );
}
