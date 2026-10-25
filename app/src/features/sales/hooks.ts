import { useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryClient';
import { useMembership } from '@/providers/AuthProvider';
import { invoicesApi, quotesApi } from './api';

/** Loads a quote; does nothing without an id (e.g. when creating). */
export function useQuote(id: string | undefined) {
  const { organization } = useMembership();
  return useQuery({
    queryKey: [...queryKeys.quotes(organization.id), 'detail', id],
    queryFn: async () => (await quotesApi.get(organization.id, id!)).quote,
    enabled: id !== undefined,
  });
}

/** Loads an invoice; does nothing without an id (e.g. when creating). */
export function useInvoice(id: string | undefined) {
  const { organization } = useMembership();
  return useQuery({
    queryKey: [...queryKeys.invoices(organization.id), 'detail', id],
    queryFn: async () => (await invoicesApi.get(organization.id, id!)).invoice,
    enabled: id !== undefined,
  });
}

/** Refreshes quote and invoice lists, details and the dashboard after a change. */
export function useInvalidateSales() {
  const { organization } = useMembership();
  const queryClient = useQueryClient();

  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.quotes(organization.id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.invoices(organization.id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard(organization.id) }),
    ]);
}
