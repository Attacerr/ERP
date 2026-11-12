import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { useState, type ReactElement, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListSeparator } from '@/components/ui/ListRow';
import { SearchBar } from '@/components/ui/SearchBar';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { getErrorMessage } from '@/lib/api';
import type { ListParams, Page, RecordStatus } from '@/lib/types';
import { colors, radius, spacing } from '@/theme';

const PAGE_SIZE = 25;

const statusOptions = [
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
] as const;

interface ListScreenProps<T> {
  /** Base query key; search and status are appended to it. */
  queryKey: readonly unknown[];
  fetchPage: (params: Required<Pick<ListParams, 'status' | 'limit' | 'offset'>> & { q?: string }) => Promise<Page<T>>;
  /** `items` is everything loaded so far, e.g. to show group headers. */
  renderItem: (item: T, index: number, items: T[]) => ReactElement;
  keyExtractor: (item: T) => string;
  searchPlaceholder: string;
  emptyTitle: string;
  emptyMessage?: string;
  emptyActionTitle?: string;
  onEmptyAction?: () => void;
  /** Extra filters rendered under the search bar. */
  filters?: ReactNode;
  /** Shows the Active / Archived toggle (master data). Default true. */
  archiveToggle?: boolean;
  /** Treats the list as filtered (e.g. a status chip is selected). */
  filterActive?: boolean;
}

/**
 * Searchable, paginated list of active or archived records with
 * pull-to-refresh and infinite scrolling.
 */
export function ListScreen<T>({
  queryKey,
  fetchPage,
  renderItem,
  keyExtractor,
  searchPlaceholder,
  emptyTitle,
  emptyMessage,
  emptyActionTitle,
  onEmptyAction,
  filters,
  archiveToggle = true,
  filterActive = false,
}: ListScreenProps<T>) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<RecordStatus>('active');
  const [refreshing, setRefreshing] = useState(false);
  const q = useDebouncedValue(search.trim());

  const query = useInfiniteQuery({
    queryKey: [...queryKey, 'list', { q, status }],
    queryFn: ({ pageParam }) =>
      fetchPage({ q: q || undefined, status, offset: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextOffset ?? undefined,
    // Keep showing the old results while a new search loads.
    placeholderData: keepPreviousData,
  });

  const items = query.data?.pages.flatMap((page) => page.items) ?? [];

  const refresh = async () => {
    setRefreshing(true);
    await query.refetch();
    setRefreshing(false);
  };

  const filtered = q !== '' || status === 'archived' || filterActive;

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <SearchBar value={search} onChangeText={setSearch} placeholder={searchPlaceholder} />
        {archiveToggle ? (
          <SegmentedControl options={statusOptions} value={status} onChange={setStatus} />
        ) : null}
        {filters}
      </View>

      {query.isPending ? (
        <ActivityIndicator style={styles.loading} />
      ) : query.isError && items.length === 0 ? (
        <View style={styles.error}>
          <Banner message={getErrorMessage(query.error)} />
          <Button title="Try again" variant="secondary" onPress={() => query.refetch()} />
        </View>
      ) : (
        <FlatList
          testID="record-list"
          data={items}
          keyExtractor={keyExtractor}
          renderItem={({ item, index }) => renderItem(item, index, items)}
          ItemSeparatorComponent={ListSeparator}
          contentContainerStyle={styles.listContent}
          style={styles.list}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onEndReachedThreshold={0.5}
          onEndReached={() => {
            if (query.hasNextPage && !query.isFetchingNextPage) {
              void query.fetchNextPage();
            }
          }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
          ListEmptyComponent={
            filtered ? (
              <EmptyState
                icon="search-outline"
                title={status === 'archived' && !q ? 'Nothing archived' : 'No matches'}
                message={q ? `Nothing found for "${q}".` : undefined}
              />
            ) : (
              <EmptyState
                title={emptyTitle}
                message={emptyMessage}
                actionTitle={emptyActionTitle}
                onAction={onEmptyAction}
              />
            )
          }
          ListFooterComponent={
            query.isFetchingNextPage ? <ActivityIndicator style={styles.footer} /> : undefined
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  toolbar: {
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  loading: {
    marginTop: spacing.xxl,
  },
  error: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  list: {
    flex: 1,
  },
  listContent: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.xl,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  footer: {
    paddingVertical: spacing.lg,
  },
});
