import { buildDocumentHtml, escapeHtml, type DocumentTemplateInput } from '@/features/sales/documentTemplate';
import { organization } from '../../../test-utils/fixtures';

const input = (overrides: Partial<DocumentTemplateInput> = {}): DocumentTemplateInput => ({
  kind: 'quote',
  number: 'Q-0007',
  organization: { ...organization, paymentInstructions: 'Reg. 1234 Account 5678' },
  customer: {
    name: 'Nordic Bikes',
    contactName: 'Ole Hansen',
    email: 'ole@nordicbikes.dk',
    phone: null,
    addressLine1: 'Havnegade 1',
    addressLine2: null,
    postalCode: '8000',
    city: 'Aarhus',
    countryCode: 'DK',
  },
  issueDate: '2026-10-04',
  secondDate: '2026-11-03',
  lines: [
    {
      id: 'l1',
      productId: null,
      description: 'Consulting',
      quantity: 2,
      unit: 'hour',
      unitPriceMinor: 12550,
      discountPercent: 10,
      subtotalMinor: 25100,
      discountMinor: 2510,
      totalMinor: 22590,
    },
  ],
  subtotalMinor: 25100,
  discountMinor: 2510,
  totalMinor: 22590,
  notes: null,
  ...overrides,
});

describe('buildDocumentHtml', () => {
  it('includes the number, parties, lines and totals', () => {
    const html = buildDocumentHtml(input());

    expect(html).toContain('Quote Q-0007');
    expect(html).toContain('Acme ApS');
    expect(html).toContain('Nordic Bikes');
    expect(html).toContain('Att. Ole Hansen');
    expect(html).toContain('8000 Aarhus');
    expect(html).toContain('Consulting');
    expect(html).toContain('Valid until');
    expect(html).toMatch(/225[.,]90/);
    // Discount column and subtotal only appear when there are discounts.
    expect(html).toContain('Disc.');
    expect(html).toContain('Subtotal');
  });

  it('leaves out the discount column without discounts', () => {
    const html = buildDocumentHtml(
      input({
        lines: [{ ...input().lines[0], discountPercent: 0, discountMinor: 0, totalMinor: 25100 }],
        discountMinor: 0,
        totalMinor: 25100,
      }),
    );
    expect(html).not.toContain('Disc.');
    expect(html).not.toContain('Subtotal');
  });

  it('shows payment details and the balance on invoices only', () => {
    const quote = buildDocumentHtml(input());
    const invoice = buildDocumentHtml(
      input({ kind: 'invoice', number: 'INV-0001', amountPaidMinor: 10000 }),
    );

    expect(quote).not.toContain('Reg. 1234');
    expect(invoice).toContain('Invoice INV-0001');
    expect(invoice).toContain('Due date');
    expect(invoice).toContain('Reg. 1234 Account 5678');
    expect(invoice).toContain('Balance due');
  });

  it('labels drafts and adds a stamp', () => {
    const html = buildDocumentHtml(input({ kind: 'invoice', number: null, stamp: 'DRAFT' }));
    expect(html).toContain('Draft invoice');
    expect(html).toContain('class="stamp">DRAFT');
  });

  it('escapes user-entered text', () => {
    const html = buildDocumentHtml(
      input({
        customer: { ...input().customer, name: '<script>alert(1)</script>' },
        notes: 'Line one\nLine "two" & more',
      }),
    );
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('Line one<br />Line &quot;two&quot; &amp; more');
  });
});

describe('escapeHtml', () => {
  it('escapes all HTML special characters', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });
});
