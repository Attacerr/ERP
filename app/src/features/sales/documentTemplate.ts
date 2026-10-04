import { formatDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { countryName } from '@/lib/regions';
import type { Organization } from '@/lib/types';
import type { DocumentCustomer, DocumentLine } from './types';

// One HTML layout for both the in-app preview (WebView) and the PDF
// (expo-print). Inline styles only: there are no external assets.

export interface DocumentTemplateInput {
  kind: 'quote' | 'invoice';
  /** null for draft invoices, which get their number when sent. */
  number: string | null;
  organization: Organization;
  customer: DocumentCustomer;
  issueDate: string;
  /** Valid until (quote) or due date (invoice). */
  secondDate: string;
  lines: DocumentLine[];
  subtotalMinor: number;
  discountMinor: number;
  totalMinor: number;
  /** Invoices: amount paid so far. */
  amountPaidMinor?: number;
  notes: string | null;
  /** Watermark for drafts and voided invoices. */
  stamp?: string | null;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Escapes text and keeps the user's line breaks. */
const text = (value: string | null | undefined) =>
  value ? escapeHtml(value).replace(/\n/g, '<br />') : '';

const addressLines = (party: {
  addressLine1: string | null;
  addressLine2: string | null;
  postalCode: string | null;
  city: string | null;
  countryCode: string | null;
}) =>
  [
    party.addressLine1,
    party.addressLine2,
    [party.postalCode, party.city].filter(Boolean).join(' '),
    party.countryCode ? countryName(party.countryCode) : null,
  ].filter(Boolean) as string[];

const formatQuantity = (quantity: number) =>
  Number.isInteger(quantity) ? String(quantity) : quantity.toFixed(2).replace(/0$/, '');

export function buildDocumentHtml(input: DocumentTemplateInput): string {
  const { organization: org, customer } = input;
  const money = (minor: number) => escapeHtml(formatMoney(minor, org.currencyCode));
  const title = input.kind === 'quote' ? 'Quote' : 'Invoice';
  const heading = input.number ? `${title} ${input.number}` : `Draft ${title.toLowerCase()}`;
  const secondDateLabel = input.kind === 'quote' ? 'Valid until' : 'Due date';
  const hasDiscounts = input.lines.some((line) => line.discountPercent > 0);
  const balance =
    input.amountPaidMinor !== undefined ? input.totalMinor - input.amountPaidMinor : null;

  const fromLines = [
    ...addressLines(org),
    org.email,
    org.phone,
  ].filter(Boolean) as string[];

  const toLines = [
    customer.contactName ? `Att. ${customer.contactName}` : null,
    ...addressLines(customer),
    customer.email,
  ].filter(Boolean) as string[];

  const rows = input.lines
    .map(
      (line) => `
        <tr>
          <td>${text(line.description)}</td>
          <td class="num">${escapeHtml(formatQuantity(line.quantity))} ${escapeHtml(line.unit)}</td>
          <td class="num">${money(line.unitPriceMinor)}</td>
          ${hasDiscounts ? `<td class="num">${line.discountPercent > 0 ? `${line.discountPercent}%` : ''}</td>` : ''}
          <td class="num">${money(line.totalMinor)}</td>
        </tr>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(heading)}</title>
<style>
  @page { margin: 32px; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Helvetica Neue', Roboto, Arial, sans-serif; color: #111827; font-size: 12px; line-height: 1.45; margin: 0; padding: 16px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; margin-bottom: 28px; }
  h1 { font-size: 24px; margin: 0 0 4px; }
  .org-name { font-size: 15px; font-weight: 700; }
  .muted { color: #6B7280; }
  .parties { display: flex; justify-content: space-between; gap: 24px; margin-bottom: 24px; }
  .label { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #6B7280; margin-bottom: 4px; }
  .dates td { padding: 1px 0 1px 16px; text-align: right; }
  .dates td:first-child { padding-left: 0; text-align: left; color: #6B7280; }
  table.lines { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  table.lines th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; color: #6B7280; border-bottom: 1px solid #DDE2E8; padding: 6px 4px; }
  table.lines td { border-bottom: 1px solid #EEF1F5; padding: 8px 4px; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; }
  table.totals { margin-left: auto; border-collapse: collapse; min-width: 220px; }
  table.totals td { padding: 3px 4px; }
  table.totals .grand td { font-size: 14px; font-weight: 700; border-top: 1px solid #111827; padding-top: 6px; }
  .notes { margin-top: 24px; }
  .stamp { position: fixed; top: 40%; left: 0; right: 0; text-align: center; font-size: 72px; font-weight: 800; color: rgba(198, 40, 40, 0.12); transform: rotate(-20deg); pointer-events: none; }
</style>
</head>
<body>
  ${input.stamp ? `<div class="stamp">${escapeHtml(input.stamp)}</div>` : ''}
  <div class="header">
    <div>
      <div class="org-name">${escapeHtml(org.name)}</div>
      <div class="muted">${fromLines.map(escapeHtml).join('<br />')}</div>
    </div>
    <div>
      <h1>${escapeHtml(heading)}</h1>
      <table class="dates">
        <tr><td>Date</td><td>${escapeHtml(formatDate(input.issueDate))}</td></tr>
        <tr><td>${secondDateLabel}</td><td>${escapeHtml(formatDate(input.secondDate))}</td></tr>
      </table>
    </div>
  </div>

  <div class="parties">
    <div>
      <div class="label">${input.kind === 'quote' ? 'Prepared for' : 'Bill to'}</div>
      <strong>${escapeHtml(customer.name)}</strong><br />
      ${toLines.map(escapeHtml).join('<br />')}
    </div>
  </div>

  <table class="lines">
    <thead>
      <tr>
        <th>Description</th>
        <th class="num">Qty</th>
        <th class="num">Price</th>
        ${hasDiscounts ? '<th class="num">Disc.</th>' : ''}
        <th class="num">Amount</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  <table class="totals">
    ${
      input.discountMinor > 0
        ? `<tr><td>Subtotal</td><td class="num">${money(input.subtotalMinor)}</td></tr>
           <tr><td>Discount</td><td class="num">−${money(input.discountMinor)}</td></tr>`
        : ''
    }
    <tr class="grand"><td>Total</td><td class="num">${money(input.totalMinor)}</td></tr>
    ${
      input.amountPaidMinor
        ? `<tr><td>Paid</td><td class="num">−${money(input.amountPaidMinor)}</td></tr>
           <tr><td><strong>Balance due</strong></td><td class="num"><strong>${money(balance ?? 0)}</strong></td></tr>`
        : ''
    }
  </table>

  ${input.notes ? `<div class="notes"><div class="label">Notes</div>${text(input.notes)}</div>` : ''}
  ${
    input.kind === 'invoice' && org.paymentInstructions
      ? `<div class="notes"><div class="label">Payment</div>${text(org.paymentInstructions)}</div>`
      : ''
  }
</body>
</html>`;
}
