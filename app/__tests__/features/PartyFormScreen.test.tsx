import { QueryClientProvider } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Alert, Text } from 'react-native';
import { PartyFormScreen } from '@/features/master-data/PartyFormScreen';
import { api, ApiError } from '@/lib/api';
import type { Membership } from '@/lib/types';
import { customer, membership } from '../../test-utils/fixtures';
import { createTestQueryClient } from '../../test-utils/queryClient';

let mockMembership: Membership = membership('owner');

jest.mock('@/providers/AuthProvider', () => ({
  useMembership: () => mockMembership,
}));

jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api'),
  api: {
    parties: {
      get: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      setArchived: jest.fn(),
    },
  },
}));

const parties = api.parties as jest.Mocked<typeof api.parties>;

function EditCustomer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PartyFormScreen kind="customers" id={id} />;
}

/** Opens the form from a list screen, so saving can navigate back to it. */
async function openForm(path: string) {
  const client = createTestQueryClient();
  await renderRouter({
    _layout: () => (
      <QueryClientProvider client={client}>
        <Stack />
      </QueryClientProvider>
    ),
    index: () => <Text>Customer list</Text>,
    'customers/new': () => <PartyFormScreen kind="customers" />,
    'customers/[id]': EditCustomer,
  });
  await act(async () => router.push(path));
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);

beforeEach(() => {
  mockMembership = membership('owner');
});

describe('creating a customer', () => {
  it('requires a name', async () => {
    await openForm('/customers/new');

    await press('Add customer');

    expect(screen.getByText('Name is required')).toBeOnTheScreen();
    expect(parties.create).not.toHaveBeenCalled();
  });

  it('validates the email format', async () => {
    await openForm('/customers/new');

    await type('Name', 'Nordic Bikes');
    await type('Email', 'not-an-email');
    await press('Add customer');

    expect(screen.getByText('Enter a valid email')).toBeOnTheScreen();
    expect(parties.create).not.toHaveBeenCalled();
  });

  it('saves the customer and returns to the list', async () => {
    parties.create.mockResolvedValue({ item: customer() });
    await openForm('/customers/new');

    await type('Name', 'Nordic Bikes');
    await type('Email', 'ole@nordicbikes.dk');
    await type('City', 'Aarhus');
    await press('Add customer');

    expect(await screen.findByText('Customer list')).toBeOnTheScreen();
    expect(parties.create).toHaveBeenCalledWith(
      'org-1',
      'customers',
      expect.objectContaining({
        name: 'Nordic Bikes',
        email: 'ole@nordicbikes.dk',
        city: 'Aarhus',
        // Defaults to the organization's country.
        countryCode: 'DK',
      }),
    );
  });

  it('shows validation errors from the API next to the field', async () => {
    parties.create.mockRejectedValue(
      new ApiError(400, 'validation_failed', 'Phone is too long', [
        { path: 'phone', message: 'Phone is too long' },
      ]),
    );
    await openForm('/customers/new');

    await type('Name', 'Nordic Bikes');
    await type('Phone', '1'.repeat(50));
    await press('Add customer');

    // Once in the banner and once under the field.
    expect(await screen.findAllByText('Phone is too long')).toHaveLength(2);
    expect(screen.queryByText('Customer list')).not.toBeOnTheScreen();
  });
});

describe('editing a customer', () => {
  it('loads the customer and saves changes', async () => {
    parties.get.mockResolvedValue({ item: customer() });
    parties.update.mockResolvedValue({ item: customer({ name: 'Nordic Bikes ApS' }) });
    await openForm('/customers/customer-1');

    const name = await screen.findByDisplayValue('Nordic Bikes');
    await fireEvent.changeText(name, 'Nordic Bikes ApS');
    await press('Save changes');

    expect(await screen.findByText('Customer list')).toBeOnTheScreen();
    expect(parties.get).toHaveBeenCalledWith('org-1', 'customers', 'customer-1');
    expect(parties.update).toHaveBeenCalledWith(
      'org-1',
      'customers',
      'customer-1',
      expect.objectContaining({ name: 'Nordic Bikes ApS', contactName: 'Ole Hansen' }),
    );
  });

  it('lets owners archive after confirming', async () => {
    parties.get.mockResolvedValue({ item: customer() });
    parties.setArchived.mockResolvedValue({ item: customer({ archivedAt: '2026-09-02T00:00:00Z' }) });
    // Press "Archive" in the confirmation dialog.
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((button) => button.text === 'Archive')?.onPress?.();
    });
    await openForm('/customers/customer-1');

    await screen.findByRole('button', { name: 'Archive customer' });
    await press('Archive customer');

    expect(await screen.findByText('Customer list')).toBeOnTheScreen();
    expect(parties.setArchived).toHaveBeenCalledWith('org-1', 'customers', 'customer-1', true);
  });

  it('offers restore for archived customers', async () => {
    parties.get.mockResolvedValue({ item: customer({ archivedAt: '2026-09-02T00:00:00Z' }) });
    await openForm('/customers/customer-1');

    expect(await screen.findByText('This customer is archived.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Restore customer' })).toBeOnTheScreen();
  });

  it('does not let members archive', async () => {
    mockMembership = membership('member');
    parties.get.mockResolvedValue({ item: customer() });
    await openForm('/customers/customer-1');

    await screen.findByDisplayValue('Nordic Bikes');

    expect(screen.queryByRole('button', { name: 'Archive customer' })).not.toBeOnTheScreen();
  });
});
