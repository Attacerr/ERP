import type { PaymentMethod } from '@/features/sales/types';

// Expense shapes returned by the API (see backend/src/lib/expenses.ts).

export interface ExpenseCategory {
  id: string;
  name: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseSummary {
  id: string;
  spentOn: string;
  description: string;
  amountMinor: number;
  currencyCode: string;
  paymentMethod: PaymentMethod;
  categoryId: string;
  categoryName: string;
  supplierId: string | null;
  supplierName: string | null;
  hasReceipt: boolean;
}

export interface Expense {
  id: string;
  categoryId: string;
  supplierId: string | null;
  description: string;
  amountMinor: number;
  currencyCode: string;
  spentOn: string;
  paymentMethod: PaymentMethod;
  notes: string | null;
  hasReceipt: boolean;
  /** Short-lived signed URL for viewing the receipt image. */
  receiptUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseInput {
  categoryId: string;
  supplierId: string | null;
  description: string;
  amountMinor: number;
  spentOn: string;
  paymentMethod: PaymentMethod;
  notes: string;
}

export type ReceiptContentType = 'image/jpeg' | 'image/png' | 'image/heic';
