import { useState, type ReactNode } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';

import { lightColors, toneColors, toneInk, useTheme, type ColorTokens, type Tone } from '@/theme';

import { AppText } from './AppText';

/** What a cell drawn by its column needs: the row's colours and the text size at this zoom. */
export type CellLook = { colors: ColorTokens; fontSize: number; zoom: number };

export type TableColumn<T> = {
  key: string;
  title: string;
  /** Width at zoom 1. */
  width: number;
  cell: (row: T) => string;
  /** Draws the cell instead of its plain text (buttons, a link). The row is then read cell by cell. */
  render?: (row: T, look: CellLook) => ReactNode;
  bold?: boolean;
  /** A colour for this cell's text (a status word). */
  color?: (row: T) => keyof ColorTokens | undefined;
  /** The whole column in a tone, over the row's own colour (the referral file's columns). */
  tone?: Tone;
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
  /**
   * A row's own colour: a soft fill (wanted plates) and/or a coloured edge at its start. A `pastel` fill is
   * light in both themes (duplicates, as in the Excel report), so its text and icons are the light theme's.
   */
  rowLook?: (row: T) => { fill?: string; edge?: string; pastel?: boolean } | undefined;
  /** 1 = normal; widths and text grow and shrink with it. */
  zoom?: number;
  /**
   * Rows of one height that scroll inside the table under a header that stays, drawn as they come into
   * view. For results that run to thousands of rows.
   */
  maxHeight?: number;
};

const ROW_HEIGHT = 40;

/** Up to this many rows are all drawn: cheap, and they scroll inside a page that is itself a list. */
const DRAW_ALL = 60;

/**
 * The first app's spreadsheet: a rounded box that scrolls sideways, a header row on a soft fill,
 * thin lines between rows and columns. The base of the results, archive and live check tables.
 */
export function DataTable<T>({ columns, rows, rowKey, rowLabel, onRowPress, rowLook, zoom = 1, maxHeight }: DataTableProps<T>) {
  const { colors, radius, spacing, type } = useTheme();
  const [room, setRoom] = useState(0);
  const hasEdge = rows.some((r) => rowLook?.(r)?.edge);
  const edgeWidth = hasEdge ? 6 : 0;
  const drawn = columns.some((c) => c.render);
  // A narrow table widens to the box, so no empty strip is left beside it.
  const natural = columns.reduce((sum, c) => sum + c.width * zoom, 0);
  const stretch = natural > 0 ? Math.max(1, (room - 2 - edgeWidth) / natural) : 1;
  const widths = columns.map((c) => Math.floor(c.width * zoom * stretch));
  const totalWidth = widths.reduce((sum, w) => sum + w, 0) + edgeWidth;
  const rowHeight = Math.round(ROW_HEIGHT * zoom);
  const fontSize = type.label.fontSize * zoom;

  const cellStyle = (i: number, fill?: string) => ({
    width: widths[i],
    paddingHorizontal: Math.round(spacing.sm * Math.min(1, zoom)),
    paddingVertical: maxHeight ? 0 : spacing.sm * zoom,
    borderStartWidth: i ? 1 : 0,
    borderStartColor: colors.border,
    backgroundColor: fill,
    justifyContent: 'center' as const,
  });
  const textStyle = { fontSize, lineHeight: fontSize * 1.5 };

  const header = (
    <View accessibilityRole="header" style={{ flexDirection: 'row', minHeight: rowHeight, backgroundColor: colors.surfaceRaised, borderStartWidth: edgeWidth, borderStartColor: 'transparent' }}>
      {columns.map((c, i) => {
        const tone = c.tone ? toneColors(colors, c.tone) : null;
        return (
          <View key={c.key} style={cellStyle(i, tone?.soft)}>
            <AppText variant="label" weight="bold" align="center" numberOfLines={maxHeight ? 1 : 2} style={[textStyle, c.tone ? { color: toneInk(colors, c.tone) } : null]}>
              {c.title}
            </AppText>
          </View>
        );
      })}
    </View>
  );

  const renderRow = (r: T) => {
    const look = rowLook?.(r);
    const ink = look?.pastel ? lightColors : colors;
    return (
      <Pressable
        key={rowKey(r)}
        accessible={!drawn}
        accessibilityRole={onRowPress ? 'button' : undefined}
        accessibilityLabel={rowLabel(r)}
        disabled={!onRowPress}
        onPress={onRowPress ? () => onRowPress(r) : undefined}
        style={({ pressed }) => ({
          flexDirection: 'row',
          height: maxHeight ? rowHeight : undefined,
          minHeight: rowHeight,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          borderStartWidth: edgeWidth,
          borderStartColor: look?.edge ?? 'transparent',
          backgroundColor: pressed && !look?.pastel ? colors.primarySoft : look?.fill,
          opacity: pressed && look?.pastel ? 0.75 : 1,
        })}
      >
        {columns.map((c, i) => {
          const tone = c.tone ? toneColors(colors, c.tone) : null;
          return (
            <View key={c.key} style={cellStyle(i, tone?.soft)}>
              {c.render ? (
                c.render(r, { colors: ink, fontSize, zoom })
              ) : (
                <AppText
                  variant="label"
                  weight={c.bold ? 'bold' : 'regular'}
                  align={c.align === 'auto' ? undefined : 'center'}
                  numberOfLines={maxHeight ? 1 : (c.lines ?? 2)}
                  style={[textStyle, { color: c.tone ? toneInk(colors, c.tone) : ink[c.color?.(r) ?? 'text'] }]}
                >
                  {c.cell(r)}
                </AppText>
              )}
            </View>
          );
        })}
      </Pressable>
    );
  };

  return (
    <View onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout.width)}>
      <ScrollView horizontal showsHorizontalScrollIndicator={Boolean(maxHeight)}>
        <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface }}>
          {header}
          {maxHeight && rows.length <= DRAW_ALL ? (
            <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ width: totalWidth, height: Math.min(maxHeight, rows.length * rowHeight), flexGrow: 0 }}>
              {rows.map(renderRow)}
            </ScrollView>
          ) : maxHeight ? (
            <FlatList
              data={rows}
              keyExtractor={rowKey}
              renderItem={({ item }) => renderRow(item)}
              getItemLayout={(_, index) => ({ length: rowHeight, offset: rowHeight * index, index })}
              nestedScrollEnabled
              scrollEnabled={rows.length * rowHeight > maxHeight}
              initialNumToRender={Math.ceil(maxHeight / rowHeight) + 1}
              windowSize={5}
              keyboardShouldPersistTaps="handled"
              style={{ width: totalWidth, height: Math.min(maxHeight, rows.length * rowHeight), flexGrow: 0 }}
            />
          ) : (
            rows.map(renderRow)
          )}
        </View>
      </ScrollView>
    </View>
  );
}
