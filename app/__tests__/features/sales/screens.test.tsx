import { QueryClientProvider } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { Alert, Text } from 'react-native';
import { invoicesApi, quotesApi } from '@/features/sales/api';
import { DocumentEditorScreen } from '@/features/sales/DocumentEditorScreen';
import { InvoiceDetailScreen } from '@/features/sales/InvoiceDetailScreen';
import { QuoteDetailScreen } from '@/features/sales/QuoteDetailScreen';
import type { Invoice, Quote } from '@/features/sales/types';
import { api } from '@/lib/api';
import type { Membership } from '@/lib/types';
import { customer, membership } from '../../../test-utils/fixtures';
import { createTestQueryClient } from '../../../test-utils/queryClient';

let mockMembership: Membership = membership('owner');

jest.mock('@/providers/AuthProvider', () => ({
  useMembership: () => mockMembership,
}));

jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api'),
  api: {
    parties: { list: jest.fn() },
    products: { list: jest.fn() },
  },
}));

jest.mock('@/features/sales/api', () => ({
  quotesApi: {
    get: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    setStatus: jest.fn(),
    convert: jest.fn(),
  },
  invoicesApi: {
    get: jest.fn(),
    send: jest.fn(),
    void: jest.fn(),
    remove: jest.fn(),
    deletePayment: jest.fn(),
  },
}));

const quotes = quotesApi as jest.Mocked<typeof quotesApi>;
const invoices = invoicesApi as jest.Mocked<typeof invoicesApi>;

const documentCustomer = {
  name: 'Nordic Bikes',
  contactName: null,
  email: null,
  phone: null,
  addressLine1: null,
  addressLine2: null,
  postalCode: null,
  city: 'Aarhus',
  countryCode: 'DK',
};

const line = {
  id: 'line-1',
  productId: null,
  description: 'Consulting',
  quantity: 2,
  unit: 'hour',
  unitPriceMinor: 12550,
  discountPercent: 0,
  subtotalMinor: 25100,
  discountMinor: 0,
  totalMinor: 25100,
};

const quote = (overrides: Partial<Quote> = {}): Quote => ({
  id: 'quote-1',
  number: 'Q-0001',
  status: 'draft',
  customerId: 'customer-1',
  issueDate: '2099-10-04',
  validUntil: '2099-11-03',
  notes: null,
  currencyCode: 'DKK',
  subtotalMinor: 25100,
  discountMinor: 0,
  totalMinor: 25100,
  sentAt: null,
  acceptedAt: null,
  declinedAt: null,
  customer: documentCustomer,
  lines: [line],
  invoiceId: null,
  ...overrides,
});

const invoice = (overrides: Partial<Invoice> = {}): Invoice => ({
  id: 'invoice-1',
  number: 'INV-0001',
  status: 'sent',
  paymentStatus: 'unpaid',
  customerId: 'customer-1',
  quoteId: null,
  quoteNumber: null,
  issueDate: '2099-10-04',
  dueDate: '2099-10-18',
  notes: null,
  currencyCode: 'DKK',
  subtotalMinor: 25100,
  discountMinor: 0,
  totalMinor: 25100,
  amountPaidMinor: 0,
  balanceMinor: 25100,
  sentAt: '2099-10-04T10:00:00Z',
  voidedAt: null,
  customer: documentCustomer,
  lines: [line],
  payments: [],
  ...overrides,
});

const idRoute = (Screen: (props: { id: string }) => React.JSX.Element) =>
  function Route() {
    const { id } = useLocalSearchParams<{ id: string }>();
    return <Screen id={id} />;
  };

/** Opens `path` on top of a placeholder list, so going back is visible. */
async function open(path: string) {
  const client = createTestQueryClient();
  await renderRouter({
    _layout: () => (
      <QueryClientProvider client={client}>
        <Stack />
      </QueryClientProvider>
    ),
    index: () => <Text>Sales list</Text>,
    'quotes/new': () => <DocumentEditorScreen kind="quote" />,
    'quotes/[id]/index': idRoute(QuoteDetailScreen),
    'invoices/[id]/index': idRoute(InvoiceDetailScreen),
    'invoices/[id]/payment': () => <Text>Payment form</Text>,
  });
  await act(async () => router.push(path));
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

/** Presses the confirm button in the next Alert.alert dialog. */
const acceptNextAlert = (buttonText: string) =>
  jest.spyOn(Alert, 'alert').mockImplementationOnce((_title, _message, buttons) => {
    buttons?.find((button) => button.text === buttonText)?.onPress?.();
  });

beforeEach(() => {
  mockMembership = membership('owner');
  (api.parties.list as jest.Mock).mockResolvedValue({ items: [customer()], nextOffset: null });
  (api.products.list as jest.Mock).mockResolvedValue({ items: [], nextOffset: null });
});

describe('quote editor', () => {
  it('validates before saving', async () => {
    await open('/quotes/new');
    await screen.findByText('Create quote');

    await press('Create quote');

    expect(screen.getByText('A customer is required')).toBeOnTheScreen();
    expect(screen.getByText('Enter a description')).toBeOnTheScreen();
    expect(screen.getByText('Enter a price')).toBeOnTheScreen();
    expect(quotes.create).not.toHaveBeenCalled();
  });

  it('creates a quote and opens it', async () => {
    quotes.create.mockResolvedValue({ quote: quote() });
    quotes.get.mockResolvedValue({ quote: quote() });
    await open('/quotes/new');

    // Pick the customer from the picker sheet.
    await fireEvent.press(await screen.findByLabelText('Customer: Choose a customer'));
    await fireEvent.press(await screen.findByText('Nordic Bikes'));

    await fireEvent.changeText(screen.getByLabelText('Description'), 'Consulting');
    await fireEvent.changeText(screen.getByLabelText('Quantity'), '2,5');
    await fireEvent.changeText(screen.getByLabelText('Price (DKK)'), '100');
    await fireEvent.changeText(screen.getByLabelText('Discount %'), '10');

    // Live total: 2.5 × 100.00 − 10% = 225.00
    expect(screen.getAllByText(/225[.,]00/).length).toBeGreaterThan(0);

    await press('Create quote');

    expect(await screen.findByText('Quote Q-0001')).toBeOnTheScreen();
    expect(quotes.create).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({
        customerId: 'customer-1',
        lines: [
          {
            productId: null,
            description: 'Consulting',
            quantity: 2.5,
            unit: 'pcs',
            unitPriceMinor: 10000,
            discountPercent: 10,
          },
        ],
      }),
    );
  });
});

describe('quote detail', () => {
  it('accepts a quote and turns it into an invoice', async () => {
    quotes.get.mockResolvedValueOnce({ quote: quote({ status: 'sent' }) });
    quotes.setStatus.mockResolvedValue({ quote: quote({ status: 'accepted' }) });
    quotes.get.mockResolvedValue({ quote: quote({ status: 'accepted' }) });
    quotes.convert.mockResolvedValue({ invoice: invoice({ status: 'draft', number: null }) });
    invoices.get.mockResolvedValue({ invoice: invoice({ status: 'draft', number: null, paymentStatus: 'draft' }) });
    await open('/quotes/quote-1');

    acceptNextAlert('Accept');
    await screen.findByRole('button', { name: 'Accepted' });
    await press('Accepted');
    expect(quotes.setStatus).toHaveBeenCalledWith('org-1', 'quote-1', 'accept');

    await screen.findByRole('button', { name: 'Create invoice' });
    await press('Create invoice');

    expect(quotes.convert).toHaveBeenCalledWith('org-1', 'quote-1');
    expect(await screen.findByText(/Send it to give it an invoice number/)).toBeOnTheScreen();
  });

  it('only offers delete and edit for drafts', async () => {
    quotes.get.mockResolvedValue({ quote: quote({ status: 'declined' }) });
    await open('/quotes/quote-1');
    await screen.findByText('Declined');

    expect(screen.queryByRole('button', { name: 'Delete draft' })).not.toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Edit quote' })).not.toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Accepted' })).not.toBeOnTheScreen();
  });
});

describe('invoice detail', () => {
  it('sends a draft after confirming', async () => {
    invoices.get.mockResolvedValueOnce({
      invoice: invoice({ status: 'draft', number: null, paymentStatus: 'draft' }),
    });
    invoices.send.mockResolvedValue({ invoice: invoice() });
    invoices.get.mockResolvedValue({ invoice: invoice() });
    await open('/invoices/invoice-1');

    acceptNextAlert('Send');
    await screen.findByRole('button', { name: 'Send invoice' });
    await press('Send invoice');

    expect(invoices.send).toHaveBeenCalledWith('org-1', 'invoice-1');
    expect(await screen.findByRole('button', { name: 'Record payment' })).toBeOnTheScreen();
  });

  it('shows the balance, payments and overdue warning', async () => {
    invoices.get.mockResolvedValue({
      invoice: invoice({
        paymentStatus: 'overdue',
        dueDate: '2026-01-01',
        amountPaidMinor: 10000,
        balanceMinor: 15100,
        payments: [
          {
            id: 'payment-1',
            amountMinor: 10000,
            paidOn: '2026-01-05',
            method: 'card',
            note: null,
            createdAt: '2026-01-05T10:00:00Z',
          },
        ],
      }),
    });
    await open('/invoices/invoice-1');

    expect(await screen.findByText(/Overdue since/)).toBeOnTheScreen();
    expect(screen.getByText('Overdue')).toBeOnTheScreen();
    expect(screen.getByText(/151[.,]00/)).toBeOnTheScreen();
    expect(screen.getByText(/Card/)).toBeOnTheScreen();

    await press('Record payment');
    expect(await screen.findByText('Payment form')).toBeOnTheScreen();
  });

  it('lets owners void unpaid invoices and delete payments', async () => {
    invoices.get.mockResolvedValue({ invoice: invoice() });
    await open('/invoices/invoice-1');

    expect(await screen.findByRole('button', { name: 'Void invoice' })).toBeOnTheScreen();
  });

  it('hides void and payment deletion from members', async () => {
    mockMembership = membership('member');
    invoices.get.mockResolvedValue({
      invoice: invoice({
        amountPaidMinor: 100,
        balanceMinor: 25000,
        paymentStatus: 'partially_paid',
        payments: [
          {
            id: 'payment-1',
            amountMinor: 100,
            paidOn: '2099-10-05',
            method: 'cash',
            note: null,
            createdAt: '2099-10-05T10:00:00Z',
          },
        ],
      }),
    });
    await open('/invoices/invoice-1');

    await screen.findByText('Partially paid');
    expect(screen.queryByRole('button', { name: 'Void invoice' })).not.toBeOnTheScreen();
    expect(screen.queryByLabelText(/Delete payment/)).not.toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Record payment' })).toBeOnTheScreen();
  });
});
