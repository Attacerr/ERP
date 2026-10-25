import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FilterChips } from '@/components/ui/FilterChips';
import { HeaderButton } from '@/components/ui/HeaderButton';
import { ListRow } from '@/components/ui/ListRow';
import { ListScreen } from '@/components/list/ListScreen';
import { formatDate, fromISODate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { queryKeys } from '@/lib/queryClient';
import { useMembership } from '@/providers/AuthProvider';
import { colors, spacing, typography } from '@/theme';
import { expensesApi } from './api';
import { useActiveCategories } from './hooks';
import type { ExpenseSummary } from './types';

const monthLabel = (isoDate: string) => {
  try {
    return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(
      fromISODate(isoDate),
    );
  } catch {
    return isoDate.slice(0, 7);
  }
};

export function ExpenseListScreen() {
  const { organization } = useMembership();
  const categories = useActiveCategories();
  const [categoryId, setCategoryId] = useState('all');

  const categoryOptions = useMemo(
    () => [
      { value: 'all', label: 'All' },
      ...(categories.data ?? []).map((category) => ({ value: category.id, label: category.name })),
    ],
    [categories.data],
  );

  const create = () => router.push('/expenses/new');

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={typography.title}>Expenses</Text>
        <HeaderButton icon="add-circle-outline" accessibilityLabel="New expense" onPress={create} />
      </View>
      <ListScreen<ExpenseSummary>
        queryKey={[...queryKeys.expenses(organization.id), { categoryId }]}
        fetchPage={({ q, limit, offset }) =>
          expensesApi.list(organization.id, {
            q,
            limit,
            offset,
            categoryId: categoryId === 'all' ? undefined : categoryId,
          })
        }
        keyExtractor={(item) => item.id}
        renderItem={(item, index, items) => {
          // Expenses come newest first; start a new group when the month changes.
          const month = item.spentOn.slice(0, 7);
          const newMonth = index === 0 || items[index - 1].spentOn.slice(0, 7) !== month;
          return (
            <View>
              {newMonth ? (
                <Text style={[styles.month, index > 0 && styles.monthGap]}>
                  {monthLabel(item.spentOn)}
                </Text>
              ) : null}
              <ListRow
                title={item.description}
                subtitle={[formatDate(item.spentOn), item.categoryName, item.supplierName]
                  .filter(Boolean)
                  .join(' · ')}
                trailing={
                  <View style={styles.trailing}>
                    {item.hasReceipt ? (
                      <Ionicons
                        name="receipt-outline"
                        size={16}
                        color={colors.textMuted}
                        accessibilityLabel="Has receipt"
                      />
                    ) : null}
                    <Text style={styles.amount}>{formatMoney(item.amountMinor, item.currencyCode)}</Text>
                  </View>
                }
                onPress={() => router.push(`/expenses/${item.id}`)}
              />
            </View>
          );
        }}
        archiveToggle={false}
        filterActive={categoryId !== 'all'}
        filters={
          categoryOptions.length > 1 ? (
            <FilterChips options={categoryOptions} value={categoryId} onChange={setCategoryId} />
          ) : null
        }
        searchPlaceholder="Search expenses"
        emptyTitle="No expenses yet"
        emptyMessage="Record what the business spends, with a photo of the receipt."
        emptyActionTitle="New expense"
        onEmptyAction={create}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  month: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    backgroundColor: colors.background,
    paddingVertical: spacing.sm,
  },
  monthGap: {
    paddingTop: spacing.lg,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  amount: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.text,
  },
});
