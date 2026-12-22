import { useState } from 'react';
import { View } from 'react-native';

import { AppText, SearchBox, SelectRow, type IconName } from '@/components/ui';
import { useTheme } from '@/theme';

export type PickItem = { id: string; name: string; note?: string; disabled?: boolean };

/** More than this and the search does the finding. */
const SHOWN = 30;
/** A shorter list needs no search. */
const SEARCH_FROM = 5;

/** People or groups to pick one from: a name, what to know about it, and a search. */
export function PickList({ items, picked, onPick, icon, empty }: { items: PickItem[]; picked?: string | null; onPick: (item: PickItem) => void; icon: IconName; empty: string }) {
  const { spacing } = useTheme();
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  const found = term ? items.filter((i) => `${i.name} ${i.note ?? ''}`.toLowerCase().includes(term)) : items;

  return (
    <View style={{ gap: spacing.sm }}>
      {items.length >= SEARCH_FROM ? <SearchBox placeholder="ابحث بالاسم" onSearch={setSearch} delayMs={0} /> : null}
      {found.slice(0, SHOWN).map((i) => (
        <SelectRow key={i.id} label={i.name} subtitle={i.note} icon={icon} selected={i.id === picked} disabled={i.disabled} onPress={() => onPick(i)} />
      ))}
      {found.length ? null : (
        <AppText variant="label" color="textMuted" align="center">
          {items.length ? 'لا توجد نتائج لهذا البحث.' : empty}
        </AppText>
      )}
      {found.length > SHOWN ? (
        <AppText variant="caption" color="textMuted" align="center">
          {`وهناك ${found.length - SHOWN} غيرهم. ابحث بالاسم للوصول إليهم.`}
        </AppText>
      ) : null}
    </View>
  );
}
