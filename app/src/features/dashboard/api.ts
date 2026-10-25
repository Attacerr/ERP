import type { InvoiceSummary } from '@/features/sales/types';
import { request } from '@/lib/api';

export type DashboardPeriod = 'this_month' | 'last_month' | 'this_year';

export interface Dashboard {
  period: DashboardPeriod;
  from: string;
  to: string;
  invoicedMinor: number;
  receivedMinor: number;
  expensesMinor: number;
  /** Received minus expenses in the period (cash basis). */
  netMinor: number;
  outstandingMinor: number;
  overdueCount: number;
  overdueMinor: number;
  openQuotesCount: number;
  openQuotesMinor: number;
  topCategories: { id: string; name: string; amountMinor: number }[];
  overdueInvoices: InvoiceSummary[];
}

export interface ActivityItem {
  id: string;
  kind: string;
  entityType: 'quote' | 'invoice' | 'expense';
  entityId: string;
  summary: string;
  amountMinor: number | null;
  actorName: string | null;
  createdAt: string;
}

const base = (organizationId: string) => `/organizations/${organizationId}`;

export const dashboardApi = {
  get: (organizationId: string, period: DashboardPeriod) =>
    request<Dashboard>(`${base(organizationId)}/dashboard`, { query: { period } }),
  activity: (organizationId: string, limit = 20) =>
    request<{ items: ActivityItem[] }>(`${base(organizationId)}/activity`, { query: { limit } }),
};
