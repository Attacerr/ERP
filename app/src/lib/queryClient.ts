import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';
import { ApiError } from '@/lib/api';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Client errors (validation, not found, forbidden) won't fix themselves.
      retry: (failureCount, error) =>
        !(error instanceof ApiError && error.status >= 400 && error.status < 500) &&
        failureCount < 2,
    },
  },
});

// Refetch stale queries when the app returns to the foreground.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (status) => {
    focusManager.setFocused(status === 'active');
  });
}

/** Query keys are scoped by organization so switching orgs never mixes data. */
export const queryKeys = {
  organization: (organizationId: string) => ['org', organizationId] as const,
  members: (organizationId: string) => ['org', organizationId, 'members'] as const,
  invites: (organizationId: string) => ['org', organizationId, 'invites'] as const,
  parties: (organizationId: string, kind: string) => ['org', organizationId, kind] as const,
  products: (organizationId: string) => ['org', organizationId, 'products'] as const,
  quotes: (organizationId: string) => ['org', organizationId, 'quotes'] as const,
  invoices: (organizationId: string) => ['org', organizationId, 'invoices'] as const,
  expenses: (organizationId: string) => ['org', organizationId, 'expenses'] as const,
  expenseCategories: (organizationId: string) =>
    ['org', organizationId, 'expense-categories'] as const,
  /** Dashboard figures and the activity feed. */
  dashboard: (organizationId: string) => ['org', organizationId, 'dashboard'] as const,
};
