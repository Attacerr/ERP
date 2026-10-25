import { request } from '@/lib/api';
import type { ListParams, Page } from '@/lib/types';
import type {
  Expense,
  ExpenseCategory,
  ExpenseInput,
  ExpenseSummary,
  ReceiptContentType,
} from './types';

const base = (organizationId: string) => `/organizations/${organizationId}`;

export interface ExpenseListParams {
  q?: string;
  categoryId?: string;
  supplierId?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

export const expensesApi = {
  list: (organizationId: string, params: ExpenseListParams) =>
    request<Page<ExpenseSummary>>(`${base(organizationId)}/expenses`, { query: { ...params } }),
  get: (organizationId: string, id: string) =>
    request<{ expense: Expense }>(`${base(organizationId)}/expenses/${id}`),
  create: (organizationId: string, body: ExpenseInput) =>
    request<{ expense: Expense }>(`${base(organizationId)}/expenses`, { method: 'POST', body }),
  update: (organizationId: string, id: string, body: ExpenseInput) =>
    request<{ expense: Expense }>(`${base(organizationId)}/expenses/${id}`, {
      method: 'PUT',
      body,
    }),
  remove: (organizationId: string, id: string) =>
    request<void>(`${base(organizationId)}/expenses/${id}`, { method: 'DELETE' }),
  receiptUploadUrl: (organizationId: string, id: string, contentType: ReceiptContentType) =>
    request<{ path: string; token: string; signedUrl: string }>(
      `${base(organizationId)}/expenses/${id}/receipt/upload-url`,
      { method: 'POST', body: { contentType } },
    ),
  attachReceipt: (organizationId: string, id: string, path: string) =>
    request<{ expense: Expense }>(`${base(organizationId)}/expenses/${id}/receipt`, {
      method: 'PUT',
      body: { path },
    }),
  removeReceipt: (organizationId: string, id: string) =>
    request<{ expense: Expense }>(`${base(organizationId)}/expenses/${id}/receipt`, {
      method: 'DELETE',
    }),
};

export const categoriesApi = {
  list: (organizationId: string, params: ListParams) =>
    request<Page<ExpenseCategory>>(`${base(organizationId)}/expense-categories`, {
      query: { ...params },
    }),
  get: (organizationId: string, id: string) =>
    request<{ item: ExpenseCategory }>(`${base(organizationId)}/expense-categories/${id}`),
  create: (organizationId: string, name: string) =>
    request<{ item: ExpenseCategory }>(`${base(organizationId)}/expense-categories`, {
      method: 'POST',
      body: { name },
    }),
  rename: (organizationId: string, id: string, name: string) =>
    request<{ item: ExpenseCategory }>(`${base(organizationId)}/expense-categories/${id}`, {
      method: 'PATCH',
      body: { name },
    }),
  setArchived: (organizationId: string, id: string, archived: boolean) =>
    request<{ item: ExpenseCategory }>(
      `${base(organizationId)}/expense-categories/${id}/${archived ? 'archive' : 'restore'}`,
      { method: 'POST' },
    ),
};
