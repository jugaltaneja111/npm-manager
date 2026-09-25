export type StatusFilter = 'all' | 'enabled' | 'disabled';
export type SslFilter = 'all' | 'ssl' | 'none';

export type FilterAccessors<T> = {
  /** Text matched (case-insensitive substring) by the search box. */
  searchText: (item: T) => string;
  sortKey: (item: T) => string;
  enabled?: (item: T) => boolean;
  hasSsl?: (item: T) => boolean;
};

export function filterAndSort<T>(
  items: T[],
  acc: FilterAccessors<T>,
  { search, status, ssl }: { search: string; status: StatusFilter; ssl: SslFilter },
): T[] {
  const q = search.trim().toLowerCase();
  return items
    .filter((item) => {
      if (acc.enabled && status !== 'all' && acc.enabled(item) !== (status === 'enabled'))
        return false;
      if (acc.hasSsl && ssl !== 'all' && acc.hasSsl(item) !== (ssl === 'ssl')) return false;
      return !q || acc.searchText(item).toLowerCase().includes(q);
    })
    .sort((a, b) => acc.sortKey(a).localeCompare(acc.sortKey(b), undefined, { numeric: true }));
}
