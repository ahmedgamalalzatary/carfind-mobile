// The guide (contract 12), in the first app's look: made for the user's role (its own topics, then those
// of the work under it), searchable, filtered by section or category. Each topic opens to its steps, tip
// and warning; the button in the header opens or closes them all.
import { Fragment, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { AppText, Badge, Banner, Card, Divider, EmptyState, FilterChips, Icon, IconTile, SearchBox, type IconName } from '@/components/ui';
import { ROLE_LABELS, type Role } from '@/features/auth/types';
import { ShellHeader } from '@/features/shell/ShellHeader';
import { formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useSession } from '@/stores/session';
import { toneColors, toneInk, useTheme, type Tone } from '@/theme';

import { filterGuides, guideFilters, guidesFor, SECTIONS, type Guide } from './content';

type BadgeTone = Exclude<Tone, 'neutral'>;

type Look = {
  title: string;
  about: string;
  icon: IconName;
  tone: BadgeTone;
  /** What to know before anything else. */
  rules: { icon: IconName; text: string }[];
  help: { title: string; text: string };
};

const LOOKS: Record<Role, Look> = {
  User: {
    title: 'دليل الباحث الميداني',
    about: 'خطوات الفحص والتسجيل الميداني',
    icon: 'map-marker-account',
    tone: 'primary',
    rules: [
      { icon: 'volume-high', text: 'صوت عالٍ واهتزاز قوي عند رصد أي لوحة مطلوبة، حتى في الوضع الصامت.' },
      { icon: 'cellphone-lock', text: 'حسابك مربوط بهاتفك المعتمد وحده، حمايةً للقوائم والسجلات.' },
      { icon: 'wifi', text: 'التشييك المباشر يحتاج إلى الإنترنت؛ أما التسجيل فيُحفظ على الهاتف حتى يعود الاتصال.' },
    ],
    help: { title: 'هل تواجه صعوبة أو لديك استفسار؟', text: 'تواصل مع مشرف مجموعتك أو مع إدارة النظام لتحديث الصلاحيات أو تجديد الاشتراك.' },
  },
  Admin: {
    title: 'دليل مشرف المجموعة',
    about: 'إدارة الفريق ومهام العمل الميداني',
    icon: 'shield',
    tone: 'teal',
    rules: [
      { icon: 'cellphone-cog', text: 'لكل باحث هاتف معتمد واحد، ويمكنك إعادة تعيينه عندما يغيّر هاتفه.' },
      { icon: 'map-marker-radius', text: 'تطلب مواقع فريقك وقتما تحتاج إليها، وتظهر على الخريطة لحظتها فقط.' },
      { icon: 'text-box-check', text: 'كل اللوحات المطلوبة التي رصدها فريقك في صفحة واحدة.' },
      { icon: 'microphone', text: 'أدوات الباحث كلها متاحة لك أيضاً: الفرز والتسجيل والتشييك والخرائط.' },
    ],
    help: { title: 'الدعم الإشرافي والميداني', text: 'لتوسيع الصلاحيات أو تجديد الاشتراك تواصل مع إدارة النظام.' },
  },
  SuperAdmin: {
    title: 'دليل الإدارة العليا',
    about: 'إدارة الاشتراكات والمجموعات والمنظومة',
    icon: 'security',
    tone: 'warning',
    rules: [
      { icon: 'infinity', text: 'الاشتراك يُحدد بالشهور أو بتاريخ ووقت محددين، أو بلا نهاية.' },
      { icon: 'hub', text: 'توزع الأعضاء والمشرفين على المجموعات، وتحدد لكل مجموعة سعة بياناتها.' },
      { icon: 'bell-ring', text: 'تذكيرات الاشتراك ورسائل الإدارة تصل إلى هواتف المستخدمين مباشرة.' },
    ],
    help: { title: 'إدارة النظام', text: 'حالة النظام وأعداد الحسابات والملفات في تبويب «النظام والحساب».' },
  },
};

const TOPICS: Record<string, { icon: IconName; tone: BadgeTone }> = {
  recording: { icon: 'microphone', tone: 'primary' },
  'live-check': { icon: 'radar', tone: 'teal' },
  'wanted-alerts': { icon: 'volume-high', tone: 'danger' },
  battery: { icon: 'battery-charging', tone: 'warning' },
  subscription: { icon: 'card-account-details-outline', tone: 'primary' },
  'weak-internet': { icon: 'wifi-strength-1-alert', tone: 'teal' },
  members: { icon: 'account-group', tone: 'primary' },
  'member-locations': { icon: 'map', tone: 'teal' },
  'data-file-permissions': { icon: 'folder-account', tone: 'warning' },
  'group-matches': { icon: 'table', tone: 'primary' },
  'reset-device': { icon: 'cellphone-remove', tone: 'danger' },
  'users-admins': { icon: 'shield-account', tone: 'teal' },
  subscriptions: { icon: 'timer-sand', tone: 'primary' },
  groups: { icon: 'hub', tone: 'warning' },
  files: { icon: 'cloud-upload', tone: 'primary' },
  push: { icon: 'bell-ring', tone: 'danger' },
};

const ALL = '';

export function GuidelinesScreen() {
  const { colors, spacing } = useTheme();
  const role = useSession((s) => s.session?.user.role) ?? 'User';
  const look = LOOKS[role];
  const guides = guidesFor(role);
  const [filter, setFilter] = useState(ALL);
  const [search, setSearch] = useState('');
  /** A new number empties the search box, which keeps its own text. */
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState<string[]>([]);

  const shown = filterGuides(guides, filter || null, search);
  const allOpen = shown.length > 0 && shown.every((g) => open.includes(g.id));
  const divided = role !== 'User' && !filter && !search;

  const toggle = (id: string) => {
    tick.selection();
    setOpen((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  };
  const toggleAll = () => {
    tick.light();
    setOpen(allOpen ? [] : shown.map((g) => g.id));
  };
  const reset = () => {
    setFilter(ALL);
    setSearch('');
    setRound((n) => n + 1);
  };

  return (
    <View style={{ flex: 1 }}>
      <ShellHeader title={look.title} back trailing={shown.length ? <ToggleAll open={allOpen} tone={look.tone} onPress={toggleAll} /> : null} />
      <View style={{ gap: spacing.sm, padding: spacing.md, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Badge text={ROLE_LABELS[role]} tone={look.tone} icon={look.icon} />
          <AppText variant="caption" color="textMuted" style={{ flex: 1 }}>
            {look.about}
          </AppText>
        </View>
        <SearchBox key={round} placeholder="ابحث عن إرشاد أو خطوة أو كلمة" onSearch={setSearch} delayMs={200} />
        <FilterChips
          role="radio"
          tone={look.tone}
          options={[{ value: ALL, label: 'الكل' }, ...guideFilters(guides).map((name) => ({ value: name, label: name }))]}
          value={filter}
          onChange={setFilter}
        />
      </View>

      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.md }} keyboardShouldPersistTaps="handled">
        {shown.length ? (
          <>
            <Rules look={look} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Icon name="book-open-variant" size={18} color="primary" />
              <AppText variant="label" weight="bold" accessibilityRole="header">
                قائمة الإرشادات
              </AppText>
              <Badge text={formatNumber(shown.length)} tone={look.tone} />
              <AppText variant="caption" color="textMuted" style={{ flex: 1, textAlign: 'left' }}>
                اضغط للتفاصيل
              </AppText>
            </View>
            {shown.map((g, i) => (
              <Fragment key={g.id}>
                {divided && g.audience !== shown[i - 1]?.audience ? <SectionBar audience={g.audience} /> : null}
                <GuideCard guide={g} open={open.includes(g.id)} onToggle={() => toggle(g.id)} />
              </Fragment>
            ))}
            <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
              <IconTile name="face-agent" tone="teal" size={44} />
              <View style={{ flex: 1 }}>
                <AppText variant="label" weight="bold">
                  {look.help.title}
                </AppText>
                <AppText variant="caption" color="textMuted">
                  {look.help.text}
                </AppText>
              </View>
            </Card>
          </>
        ) : (
          <EmptyState
            icon="magnify-close"
            title="لا توجد إرشادات مطابقة لبحثك"
            hint="جرّب كلمات أخرى أو اختر تصنيفاً آخر من القائمة العلوية."
            action={{ label: 'إعادة ضبط البحث', onPress: reset }}
          />
        )}
      </ScrollView>
    </View>
  );
}

function ToggleAll({ open, tone, onPress }: { open: boolean; tone: Tone; onPress: () => void }) {
  const { colors, radius, touchTarget } = useTheme();
  const { strong, soft } = toneColors(colors, tone);
  const size = touchTarget - 8;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={open ? 'طي الكل' : 'توسيع الكل'}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: `${strong}4D`,
        backgroundColor: soft,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon name={open ? 'unfold-less-horizontal' : 'unfold-more-horizontal'} size={22} color={tone === 'primary' ? 'primary' : tone === 'teal' ? 'teal' : 'warning'} />
    </Pressable>
  );
}

/** What matters most to this role, on a card that fades from its colour. */
function Rules({ look }: { look: Look }) {
  const { colors, radius, spacing } = useTheme();
  const { strong, soft } = toneColors(colors, look.tone);
  return (
    <View
      style={{
        gap: spacing.sm,
        padding: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: `${strong}4D`,
        backgroundColor: colors.surface,
        backgroundImage: `linear-gradient(225deg, ${soft}, ${colors.surface})`,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Icon name="lightbulb-on" size={20} color={look.tone} />
        <AppText variant="label" weight="bold" style={{ flex: 1 }}>
          قواعد أساسية لأفضل تجربة:
        </AppText>
      </View>
      {look.rules.map((rule) => (
        <View key={rule.icon} style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Icon name={rule.icon} size={16} color={look.tone} />
          <AppText variant="caption" color="textMuted" style={{ flex: 1 }}>
            {rule.text}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** Between the topics of one kind of work and the next. */
function SectionBar({ audience }: { audience: Role }) {
  const { colors, radius, spacing } = useTheme();
  const { icon, tone } = LOOKS[audience];
  const { strong, soft } = toneColors(colors, tone);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: `${strong}40`,
        backgroundColor: soft,
      }}
    >
      <Icon name={icon} size={18} color={tone} />
      <AppText variant="label" weight="bold" accessibilityRole="header" style={{ flex: 1 }}>
        {SECTIONS[audience]}
      </AppText>
    </View>
  );
}

function GuideCard({ guide: g, open, onToggle }: { guide: Guide; open: boolean; onToggle: () => void }) {
  const { colors, spacing } = useTheme();
  const { icon, tone } = TOPICS[g.id] ?? { icon: 'book-open-variant', tone: 'primary' };
  const { strong, soft } = toneColors(colors, tone);
  return (
    <Card style={{ padding: spacing.md, borderColor: open ? `${strong}99` : colors.border }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={g.title}
        accessibilityHint={g.subtitle}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        hitSlop={spacing.md}
        style={{ flexDirection: 'row', gap: spacing.md }}
      >
        <IconTile name={icon} tone={tone} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <AppText variant="label" weight="bold">
            {g.title}
          </AppText>
          <AppText variant="caption" color="textMuted">
            {g.subtitle}
          </AppText>
          {/* On its own line: beside the title, as in the first app, it squeezed both. */}
          <Badge text={g.category} tone={tone} />
        </View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={24} color={open ? tone : 'textMuted'} />
      </Pressable>
      {open ? (
        <>
          <Divider />
          {g.steps.map((step, i) => (
            <View key={step} style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: `${strong}66`,
                  backgroundColor: soft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppText variant="caption" weight="bold" style={{ color: toneInk(colors, tone) }}>
                  {String(i + 1)}
                </AppText>
              </View>
              <AppText variant="label" style={{ flex: 1 }}>
                {step}
              </AppText>
            </View>
          ))}
          {g.tip ? <Banner tone="success" message={`معلومة هامة: ${g.tip}`} /> : null}
          {g.warning ? <Banner tone="danger" message={`تنبيه: ${g.warning}`} /> : null}
        </>
      ) : null}
    </Card>
  );
}
