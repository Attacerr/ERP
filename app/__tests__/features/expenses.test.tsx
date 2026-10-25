import { QueryClientProvider } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Text } from 'react-native';
import { DashboardScreen } from '@/features/dashboard/DashboardScreen';
import { dashboardApi, type Dashboard } from '@/features/dashboard/api';
import { categoriesApi, expensesApi } from '@/features/expenses/api';
import { receiptContentType, uploadReceipt } from '@/features/expenses/receipts';
import { ExpenseFormScreen } from '@/features/expenses/ExpenseFormScreen';
import type { Expense } from '@/features/expenses/types';
import { api } from '@/lib/api';
import type { Membership } from '@/lib/types';
import { account, membership } from '../../test-utils/fixtures';
import { fakeStorage } from '../../test-utils/fakeSupabase';
import { createTestQueryClient } from '../../test-utils/queryClient';

let mockMembership: Membership = membership('owner');
const mockAccount = account();

jest.mock('@/providers/AuthProvider', () => ({
  useMembership: () => mockMembership,
  useAuth: () => ({ account: mockAccount }),
}));

jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api'),
  api: { parties: { list: jest.fn() } },
}));

jest.mock('@/features/expenses/api', () => ({
  expensesApi: {
    get: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    receiptUploadUrl: jest.fn(),
    attachReceipt: jest.fn(),
    removeReceipt: jest.fn(),
  },
  categoriesApi: { list: jest.fn() },
}));

jest.mock('@/features/dashboard/api', () => ({
  dashboardApi: { get: jest.fn(), activity: jest.fn() },
}));

const expenses = expensesApi as jest.Mocked<typeof expensesApi>;
const dashboard = dashboardApi as jest.Mocked<typeof dashboardApi>;

const expense = (overrides: Partial<Expense> = {}): Expense => ({
  id: 'expense-1',
  categoryId: 'cat-materials',
  supplierId: null,
  description: 'Screws',
  amountMinor: 4995,
  currencyCode: 'DKK',
  spentOn: '2026-10-01',
  paymentMethod: 'card',
  notes: null,
  hasReceipt: false,
  receiptUrl: null,
  createdAt: '2026-10-01T10:00:00Z',
  updatedAt: '2026-10-01T10:00:00Z',
  ...overrides,
});

function EditExpense() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ExpenseFormScreen id={id} />;
}

async function open(path: string) {
  const client = createTestQueryClient();
  await renderRouter({
    _layout: () => (
      <QueryClientProvider client={client}>
        <Stack />
      </QueryClientProvider>
    ),
    index: () => <Text>Expense list</Text>,
    dashboard: DashboardScreen,
    'expenses/new': () => <ExpenseFormScreen />,
    'expenses/[id]': EditExpense,
  });
  await act(async () => router.push(path));
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

beforeEach(() => {
  mockMembership = membership('owner');
  (categoriesApi.list as jest.Mock).mockResolvedValue({
    items: [
      { id: 'cat-materials', name: 'Materials', archivedAt: null, createdAt: '', updatedAt: '' },
      { id: 'cat-travel', name: 'Travel', archivedAt: null, createdAt: '', updatedAt: '' },
    ],
    nextOffset: null,
  });
  (api.parties.list as jest.Mock).mockResolvedValue({ items: [], nextOffset: null });
});

describe('expense form', () => {
  it('requires a description, amount and category', async () => {
    await open('/expenses/new');
    await press('Add expense');

    expect(screen.getByText('Enter a description')).toBeOnTheScreen();
    expect(screen.getByText('Enter an amount')).toBeOnTheScreen();
    expect(screen.getByText('A category is required')).toBeOnTheScreen();
    expect(expenses.create).not.toHaveBeenCalled();
  });

  it('creates an expense and returns to the list', async () => {
    expenses.create.mockResolvedValue({ expense: expense() });
    await open('/expenses/new');

    await fireEvent.changeText(screen.getByLabelText('Description'), 'Screws');
    await fireEvent.changeText(screen.getByLabelText('Amount (DKK)'), '49,95');
    await fireEvent.press(await screen.findByLabelText('Category: Choose a category'));
    await fireEvent.press(await screen.findByText('Travel'));
    await fireEvent.press(screen.getByRole('radio', { name: 'Cash' }));
    await press('Add expense');

    expect(await screen.findByText('Expense list')).toBeOnTheScreen();
    expect(expenses.create).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({
        description: 'Screws',
        amountMinor: 4995,
        categoryId: 'cat-travel',
        supplierId: null,
        paymentMethod: 'cash',
      }),
    );
  });

  it('removes the receipt when the user removes it', async () => {
    expenses.get.mockResolvedValue({
      expense: expense({ hasReceipt: true, receiptUrl: 'https://example.test/r.jpg' }),
    });
    expenses.update.mockResolvedValue({ expense: expense({ hasReceipt: true }) });
    expenses.removeReceipt.mockResolvedValue({ expense: expense() });
    await open('/expenses/expense-1');

    await screen.findByLabelText('Receipt photo');
    await press('Remove');
    await press('Save changes');

    await waitFor(() => expect(expenses.removeReceipt).toHaveBeenCalledWith('org-1', 'expense-1'));
  });

  it('only lets owners and admins delete', async () => {
    mockMembership = membership('member');
    expenses.get.mockResolvedValue({ expense: expense() });
    await open('/expenses/expense-1');

    await screen.findByDisplayValue('Screws');
    expect(screen.queryByRole('button', { name: 'Delete expense' })).not.toBeOnTheScreen();
  });
});

describe('uploadReceipt', () => {
  it('uploads to the signed URL and attaches the file', async () => {
    expenses.receiptUploadUrl.mockResolvedValue({ path: 'org-1/e/f.jpg', token: 'tok', signedUrl: 'x' });
    expenses.attachReceipt.mockResolvedValue({ expense: expense({ hasReceipt: true }) });
    globalThis.fetch = jest.fn(async () => ({ arrayBuffer: async () => new ArrayBuffer(4) })) as never;

    await uploadReceipt('org-1', 'expense-1', { uri: 'file:///receipt.jpg', mimeType: 'image/jpeg' });

    expect(expenses.receiptUploadUrl).toHaveBeenCalledWith('org-1', 'expense-1', 'image/jpeg');
    expect(fakeStorage.uploadToSignedUrl).toHaveBeenCalledWith(
      'org-1/e/f.jpg',
      'tok',
      expect.any(ArrayBuffer),
      { contentType: 'image/jpeg' },
    );
    expect(expenses.attachReceipt).toHaveBeenCalledWith('org-1', 'expense-1', 'org-1/e/f.jpg');
  });

  it('maps picker mime types to supported receipt types', () => {
    expect(receiptContentType('image/jpg')).toBe('image/jpeg');
    expect(receiptContentType(null)).toBe('image/jpeg');
    expect(receiptContentType('image/HEIC')).toBe('image/heic');
    expect(receiptContentType('image/gif')).toBeNull();
  });
});

describe('dashboard', () => {
  const figures = (overrides: Partial<Dashboard> = {}): Dashboard => ({
    period: 'this_month',
    from: '2026-10-01',
    to: '2026-10-31',
    invoicedMinor: 200000,
    receivedMinor: 130000,
    expensesMinor: 150000,
    netMinor: -20000,
    outstandingMinor: 170000,
    overdueCount: 1,
    overdueMinor: 70000,
    openQuotesCount: 2,
    openQuotesMinor: 300000,
    topCategories: [
      { id: 'c1', name: 'Materials', amountMinor: 100000 },
      { id: 'c2', name: 'Travel', amountMinor: 50000 },
    ],
    overdueInvoices: [
      {
        id: 'invoice-1',
        number: 'INV-0001',
        status: 'sent',
        paymentStatus: 'overdue',
        issueDate: '2026-09-01',
        dueDate: '2026-09-15',
        currencyCode: 'DKK',
        totalMinor: 100000,
        amountPaidMinor: 30000,
        balanceMinor: 70000,
        customerId: 'customer-1',
        customerName: 'Nordic Bikes',
        quoteId: null,
      },
    ],
    ...overrides,
  });

  it('shows the figures, overdue invoices, categories and activity', async () => {
    dashboard.get.mockResolvedValue(figures());
    dashboard.activity.mockResolvedValue({
      items: [
        {
          id: 'a1',
          kind: 'payment_recorded',
          entityType: 'invoice',
          entityId: 'invoice-1',
          summary: 'Payment received for Invoice INV-0001 from Nordic Bikes',
          amountMinor: 30000,
          actorName: 'Jane Doe',
          createdAt: '2026-10-10T09:00:00Z',
        },
      ],
    });
    await open('/dashboard');

    expect(await screen.findByLabelText(/^Received: .*1[.,]?300[.,]00/)).toBeOnTheScreen();
    // A negative net is shown with a minus sign.
    expect(screen.getByLabelText(/^Net \(received − expenses\): −/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Overdue: .*700[.,]00.*, 1 invoice$/)).toBeOnTheScreen();
    expect(screen.getByText('Overdue invoices')).toBeOnTheScreen();
    expect(screen.getByText('Nordic Bikes')).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Materials: /)).toBeOnTheScreen();
    expect(await screen.findByText(/Payment received for Invoice INV-0001/)).toBeOnTheScreen();
  });

  it('loads other periods', async () => {
    dashboard.get.mockResolvedValue(figures({ overdueCount: 0, overdueMinor: 0, overdueInvoices: [] }));
    dashboard.activity.mockResolvedValue({ items: [] });
    await open('/dashboard');
    await screen.findByText('Nothing overdue');

    await fireEvent.press(screen.getByRole('radio', { name: 'This year' }));

    await waitFor(() => expect(dashboard.get).toHaveBeenLastCalledWith('org-1', 'this_year'));
    expect(screen.queryByText('Overdue invoices')).not.toBeOnTheScreen();
  });
});

