import { useState, type ReactNode } from 'react';

import { PaginationBar } from './PaginationBar';

const PAGE_SIZE = 20;

/**
 * The cards of a list the phone already holds, a page at a time: drawing hundreds at once makes a page slow to
 * open and to scroll. Give it a `key` made of the search and filter, so a new one starts at the first page.
 */
export function Paged<T>({ items, render, itemLabel }: { items: readonly T[]; render: (item: T) => ReactNode; itemLabel: string }) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  // The last page may have emptied since.
  const current = Math.min(page, pages);
  return (
    <>
      {items.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map(render)}
      <PaginationBar page={current} totalPages={pages} totalCount={items.length} itemLabel={itemLabel} onChange={setPage} />
    </>
  );
}
