// Quote and invoice shapes returned by the API
// (see backend/src/lib/documents.ts).

export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'declined';
export type InvoiceStatus = 'draft' | 'sent' | 'void';
export type PaymentStatus = 'draft' | 'unpaid' | 'partially_paid' | 'overdue' | 'paid' | 'void';
export type PaymentMethod = 'bank_transfer' | 'card' | 'cash' | 'other';

export type QuoteFilter = QuoteStatus | 'all';
export type InvoiceFilter = 'all' | 'draft' | 'open' | 'overdue' | 'paid' | 'void';

export interface LineInput {
  productId: string | null;
  description: string;
  quantity: number;
  unit: string;
  unitPriceMinor: number;
  discountPercent: number;
}

export interface DocumentLine extends LineInput {
  id: string;
  subtotalMinor: number;
  discountMinor: number;
  totalMinor: number;
}

export interface DocumentCustomer {
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  postalCode: string | null;
  city: string | null;
  countryCode: string | null;
}

export interface QuoteSummary {
  id: string;
  number: string;
  status: QuoteStatus;
  issueDate: string;
  validUntil: string;
  currencyCode: string;
  totalMinor: number;
  customerId: string;
  customerName: string;
  invoiceId: string | null;
}

export interface Quote {
  id: string;
  number: string;
  status: QuoteStatus;
  customerId: string;
  issueDate: string;
  validUntil: string;
  notes: string | null;
  currencyCode: string;
  subtotalMinor: number;
  discountMinor: number;
  totalMinor: number;
  sentAt: string | null;
  acceptedAt: string | null;
  declinedAt: string | null;
  customer: DocumentCustomer;
  lines: DocumentLine[];
  invoiceId: string | null;
}

export interface QuoteInput {
  customerId: string;
  issueDate: string;
  validUntil: string;
  notes: string;
  lines: LineInput[];
}

export interface InvoiceSummary {
  id: string;
  number: string | null;
  status: InvoiceStatus;
  paymentStatus: PaymentStatus;
  issueDate: string;
  dueDate: string;
  currencyCode: string;
  totalMinor: number;
  amountPaidMinor: number;
  balanceMinor: number;
  customerId: string;
  customerName: string;
  quoteId: string | null;
}

export interface Payment {
  id: string;
  amountMinor: number;
  paidOn: string;
  method: PaymentMethod;
  note: string | null;
  createdAt: string;
}

export interface Invoice {
  id: string;
  number: string | null;
  status: InvoiceStatus;
  paymentStatus: PaymentStatus;
  customerId: string;
  quoteId: string | null;
  quoteNumber: string | null;
  issueDate: string;
  dueDate: string;
  notes: string | null;
  currencyCode: string;
  subtotalMinor: number;
  discountMinor: number;
  totalMinor: number;
  amountPaidMinor: number;
  balanceMinor: number;
  sentAt: string | null;
  voidedAt: string | null;
  customer: DocumentCustomer;
  lines: DocumentLine[];
  payments: Payment[];
}

export interface InvoiceInput {
  customerId: string;
  issueDate: string;
  dueDate: string;
  notes: string;
  lines: LineInput[];
}

export interface PaymentInput {
  amountMinor: number;
  paidOn: string;
  method: PaymentMethod;
  note: string;
}
