import { request } from '@/lib/api';
import type { Page } from '@/lib/types';
import type {
  Invoice,
  InvoiceFilter,
  InvoiceInput,
  InvoiceSummary,
  PaymentInput,
  Quote,
  QuoteFilter,
  QuoteInput,
  QuoteSummary,
} from './types';

const base = (organizationId: string) => `/organizations/${organizationId}`;

interface DocumentListParams<Filter> {
  q?: string;
  status?: Filter;
  limit?: number;
  offset?: number;
}

export const quotesApi = {
  list: (organizationId: string, params: DocumentListParams<QuoteFilter>) =>
    request<Page<QuoteSummary>>(`${base(organizationId)}/quotes`, { query: { ...params } }),
  get: (organizationId: string, id: string) =>
    request<{ quote: Quote }>(`${base(organizationId)}/quotes/${id}`),
  create: (organizationId: string, body: QuoteInput) =>
    request<{ quote: Quote }>(`${base(organizationId)}/quotes`, { method: 'POST', body }),
  update: (organizationId: string, id: string, body: QuoteInput) =>
    request<{ quote: Quote }>(`${base(organizationId)}/quotes/${id}`, { method: 'PUT', body }),
  remove: (organizationId: string, id: string) =>
    request<void>(`${base(organizationId)}/quotes/${id}`, { method: 'DELETE' }),
  setStatus: (organizationId: string, id: string, action: 'send' | 'accept' | 'decline') =>
    request<{ quote: Quote }>(`${base(organizationId)}/quotes/${id}/${action}`, { method: 'POST' }),
  convert: (organizationId: string, id: string) =>
    request<{ invoice: Invoice }>(`${base(organizationId)}/quotes/${id}/convert`, {
      method: 'POST',
    }),
};

export const invoicesApi = {
  list: (organizationId: string, params: DocumentListParams<InvoiceFilter>) =>
    request<Page<InvoiceSummary>>(`${base(organizationId)}/invoices`, { query: { ...params } }),
  get: (organizationId: string, id: string) =>
    request<{ invoice: Invoice }>(`${base(organizationId)}/invoices/${id}`),
  create: (organizationId: string, body: InvoiceInput) =>
    request<{ invoice: Invoice }>(`${base(organizationId)}/invoices`, { method: 'POST', body }),
  update: (organizationId: string, id: string, body: InvoiceInput) =>
    request<{ invoice: Invoice }>(`${base(organizationId)}/invoices/${id}`, {
      method: 'PUT',
      body,
    }),
  remove: (organizationId: string, id: string) =>
    request<void>(`${base(organizationId)}/invoices/${id}`, { method: 'DELETE' }),
  send: (organizationId: string, id: string) =>
    request<{ invoice: Invoice }>(`${base(organizationId)}/invoices/${id}/send`, {
      method: 'POST',
    }),
  void: (organizationId: string, id: string) =>
    request<{ invoice: Invoice }>(`${base(organizationId)}/invoices/${id}/void`, {
      method: 'POST',
    }),
  recordPayment: (organizationId: string, id: string, body: PaymentInput) =>
    request<{ invoice: Invoice }>(`${base(organizationId)}/invoices/${id}/payments`, {
      method: 'POST',
      body,
    }),
  deletePayment: (organizationId: string, id: string, paymentId: string) =>
    request<{ invoice: Invoice }>(
      `${base(organizationId)}/invoices/${id}/payments/${paymentId}`,
      { method: 'DELETE' },
    ),
};
