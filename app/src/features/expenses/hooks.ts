import { useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryClient';
import { useMembership } from '@/providers/AuthProvider';
import { categoriesApi } from './api';

/** Active categories for pickers and filters (organizations have few). */
export function useActiveCategories() {
  const { organization } = useMembership();
  return useQuery({
    queryKey: [...queryKeys.expenseCategories(organization.id), 'active'],
    queryFn: async () =>
      (await categoriesApi.list(organization.id, { status: 'active', limit: 100 })).items,
  });
}

/** Refreshes expense lists, categories and the dashboard after a change. */
export function useInvalidateExpenses() {
  const { organization } = useMembership();
  const queryClient = useQueryClient();

  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.expenses(organization.id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.expenseCategories(organization.id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard(organization.id) }),
    ]);
}
