import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryClient';
import { useMembership } from '@/providers/AuthProvider';
import { dashboardApi, type DashboardPeriod } from './api';

export function useDashboard(period: DashboardPeriod) {
  const { organization } = useMembership();
  return useQuery({
    queryKey: [...queryKeys.dashboard(organization.id), 'summary', period],
    queryFn: () => dashboardApi.get(organization.id, period),
  });
}

export function useActivity() {
  const { organization } = useMembership();
  return useQuery({
    queryKey: [...queryKeys.dashboard(organization.id), 'activity'],
    queryFn: async () => (await dashboardApi.activity(organization.id)).items,
  });
}

/** Number of overdue invoices, for the Sales tab badge. */
export function useOverdueCount() {
  return useDashboard('this_month').data?.overdueCount ?? 0;
}
