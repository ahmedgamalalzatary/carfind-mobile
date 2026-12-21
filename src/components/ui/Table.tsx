import { Pressable, ScrollView, View } from 'react-native';

import { useTheme, type ColorTokens } from '@/theme';

import { AppText } from './AppText';

export type TableColumn<T> = {
  key: string;
  title: string;
  /** Width at zoom 1. */
  width: number;
  cell: (row: T) => string;
  bold?: boolean;
  /** A colour for this cell's text (a status word). */
  color?: (row: T) => keyof ColorTokens | undefined;
  /** Text lines before the cell cuts with "…". */
  lines?: number;
  align?: 'center' | 'auto';
};

export type DataTableProps<T> = {
  columns: readonly TableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  /** What a screen reader says for a row ("صف أ ب ج 1234"). */
  rowLabel: (row: T) => string;
  onRowPress?: (row: T) => void;
  /** A row's own colour: a soft fill (wanted plates) and/or a coloured edge at its start (duplicates). */
  rowLook?: (row: T) => { fill?: string; edge?: string } | undefined;
  /** 1 = normal; widths and text grow and shrink with it. */
  zoom?: number;
};

/**
 * The first app's spreadsheet: a rounded box that scrolls sideways, a header row on a soft fill,
 * thin lines between rows and columns. The base of the results, archive and live check tables.
 */
export function DataTable<T>({ columns, rows, rowKey, rowLabel, onRowPress, rowLook, zoom = 1 }: DataTableProps<T>) {
  const { colors, radius, spacing, type } = useTheme();
  const hasEdge = rows.some((r) => rowLook?.(r)?.edge);
  const edgeWidth = hasEdge ? 6 : 0;
  const cellStyle = (c: TableColumn<T>, i: number) => ({
    width: Math.round(c.width * zoom),
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm * zoom,
    borderStartWidth: i ? 1 : 0,
    borderStartColor: colors.border,
    justifyContent: 'center' as const,
  });
  const fontSize = (base: number) => ({ fontSize: base * zoom, lineHeight: base * zoom * 1.5 });

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface }}>
        <View accessibilityRole="header" style={{ flexDirection: 'row', backgroundColor: colors.surfaceRaised, borderStartWidth: edgeWidth, borderStartColor: 'transparent' }}>
          {columns.map((c, i) => (
            <View key={c.key} style={cellStyle(c, i)}>
              <AppText variant="label" weight="bold" align="center" numberOfLines={2} style={fontSize(type.label.fontSize)}>
                {c.title}
              </AppText>
            </View>
          ))}
        </View>
        {rows.map((r) => {
          const look = rowLook?.(r);
          return (
            <Pressable
              key={rowKey(r)}
              accessibilityRole={onRowPress ? 'button' : undefined}
              accessibilityLabel={rowLabel(r)}
              disabled={!onRowPress}
              onPress={onRowPress ? () => onRowPress(r) : undefined}
              style={({ pressed }) => ({
                flexDirection: 'row',
                minHeight: 40 * zoom,
                borderTopWidth: 1,
                borderTopColor: colors.border,
                borderStartWidth: edgeWidth,
                borderStartColor: look?.edge ?? 'transparent',
                backgroundColor: pressed ? colors.primarySoft : look?.fill,
              })}
            >
              {columns.map((c, i) => (
                <View key={c.key} style={cellStyle(c, i)}>
                  <AppText
                    variant="label"
                    weight={c.bold ? 'bold' : 'regular'}
                    color={c.color?.(r) ?? 'text'}
                    align={c.align === 'auto' ? undefined : 'center'}
                    numberOfLines={c.lines ?? 2}
                    style={fontSize(type.label.fontSize)}
                  >
                    {c.cell(r)}
                  </AppText>
                </View>
              ))}
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}
