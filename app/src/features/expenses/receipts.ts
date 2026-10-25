import { supabase } from '@/lib/supabase';
import { expensesApi } from './api';
import type { Expense, ReceiptContentType } from './types';

const supportedTypes: ReceiptContentType[] = ['image/jpeg', 'image/png', 'image/heic'];

/** Maps the picker's mime type to one the receipts bucket accepts. */
export function receiptContentType(mimeType: string | null | undefined): ReceiptContentType | null {
  const type = (mimeType ?? 'image/jpeg').toLowerCase();
  if (type === 'image/jpg') return 'image/jpeg';
  return supportedTypes.includes(type as ReceiptContentType) ? (type as ReceiptContentType) : null;
}

/**
 * Uploads a receipt photo for an expense: the API hands out a one-time signed
 * upload URL, the image goes straight to Supabase Storage, then the API
 * attaches it to the expense.
 */
export async function uploadReceipt(
  organizationId: string,
  expenseId: string,
  image: { uri: string; mimeType: string | null | undefined },
): Promise<Expense> {
  const contentType = receiptContentType(image.mimeType);
  if (!contentType) {
    throw new Error('Receipts must be JPEG, PNG or HEIC photos.');
  }

  const { path, token } = await expensesApi.receiptUploadUrl(organizationId, expenseId, contentType);
  const file = await (await fetch(image.uri)).arrayBuffer();

  const { error } = await supabase.storage
    .from('receipts')
    .uploadToSignedUrl(path, token, file, { contentType });
  if (error) throw error;

  return (await expensesApi.attachReceipt(organizationId, expenseId, path)).expense;
}
