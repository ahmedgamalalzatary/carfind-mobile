// The numbered page buttons, as in the first app: the first and last pages, the ones either side of
// the current page, and a gap ("•••") wherever pages are skipped.

export type PageSlot = number | 'gap';

export function pageWindow(current: number, total: number): PageSlot[] {
  const pages = new Set([1, total]);
  for (let p = current - 1; p <= current + 1; p++) if (p >= 1 && p <= total) pages.add(p);
  const slots: PageSlot[] = [];
  let previous: number | null = null;
  for (const page of [...pages].sort((a, b) => a - b)) {
    if (previous !== null && page - previous > 1) slots.push('gap');
    slots.push(page);
    previous = page;
  }
  return slots;
}
