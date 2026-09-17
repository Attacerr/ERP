import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';
import { ListScreen } from '@/components/list/ListScreen';
import { ApiError } from '@/lib/api';
import type { Page } from '@/lib/types';
import { QueryWrapper } from '../../test-utils/queryClient';

interface Item {
  id: string;
  name: string;
}

const page = (names: string[], nextOffset: number | null = null): Page<Item> => ({
  items: names.map((name) => ({ id: name, name })),
  nextOffset,
});

const fetchPage = jest.fn();
const onEmptyAction = jest.fn();

const renderList = () =>
  render(
    <ListScreen<Item>
      queryKey={['test', 'items']}
      fetchPage={fetchPage}
      keyExtractor={(item) => item.id}
      renderItem={(item) => <Text>{item.name}</Text>}
      searchPlaceholder="Search items"
      emptyTitle="No items yet"
      emptyActionTitle="Add item"
      onEmptyAction={onEmptyAction}
    />,
    { wrapper: QueryWrapper },
  );

it('shows the first page of active records', async () => {
  fetchPage.mockResolvedValue(page(['Alpha', 'Beta']));

  await renderList();

  expect(await screen.findByText('Alpha')).toBeOnTheScreen();
  expect(screen.getByText('Beta')).toBeOnTheScreen();
  expect(fetchPage).toHaveBeenCalledWith({ q: undefined, status: 'active', offset: 0, limit: 25 });
});

it('shows an empty state with an action when there are no records', async () => {
  fetchPage.mockResolvedValue(page([]));

  await renderList();

  expect(await screen.findByText('No items yet')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Add item' }));
  expect(onEmptyAction).toHaveBeenCalled();
});

it('searches after the user stops typing', async () => {
  fetchPage.mockImplementation(async ({ q }: { q?: string }) =>
    q ? page(['Beta']) : page(['Alpha', 'Beta']),
  );
  await renderList();
  await screen.findByText('Alpha');

  const input = screen.getByLabelText('Search items');
  for (const text of [' ', ' b', ' be', ' bet', ' bet ']) {
    await fireEvent.changeText(input, text);
  }

  await waitFor(() => expect(screen.queryByText('Alpha')).not.toBeOnTheScreen());
  expect(fetchPage).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'bet', offset: 0 }));
  // Debounced and trimmed: one request for the search, not one per keystroke.
  expect(fetchPage).toHaveBeenCalledTimes(2);
});

it('shows a "no matches" message instead of the empty state when searching', async () => {
  fetchPage.mockImplementation(async ({ q }: { q?: string }) => (q ? page([]) : page(['Alpha'])));
  await renderList();
  await screen.findByText('Alpha');

  await fireEvent.changeText(screen.getByLabelText('Search items'), 'zzz');

  expect(await screen.findByText('No matches')).toBeOnTheScreen();
  expect(screen.queryByText('No items yet')).not.toBeOnTheScreen();
});

it('switches to archived records', async () => {
  fetchPage.mockImplementation(async ({ status }: { status: string }) =>
    status === 'archived' ? page(['Old one']) : page(['Alpha']),
  );
  await renderList();
  await screen.findByText('Alpha');

  await fireEvent.press(screen.getByRole('radio', { name: 'Archived' }));

  expect(await screen.findByText('Old one')).toBeOnTheScreen();
  expect(fetchPage).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'archived' }));
});

it('loads the next page at the end of the list', async () => {
  fetchPage.mockImplementation(async ({ offset }: { offset: number }) =>
    offset === 0 ? page(['Alpha'], 25) : page(['Zulu']),
  );
  await renderList();
  await screen.findByText('Alpha');

  await fireEvent(screen.getByTestId('record-list'), 'endReached');

  expect(await screen.findByText('Zulu')).toBeOnTheScreen();
  expect(screen.getByText('Alpha')).toBeOnTheScreen();
  expect(fetchPage).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 25 }));
});

it('does not request more pages on the last page', async () => {
  fetchPage.mockResolvedValue(page(['Alpha']));
  await renderList();
  await screen.findByText('Alpha');

  await fireEvent(screen.getByTestId('record-list'), 'endReached');

  expect(fetchPage).toHaveBeenCalledTimes(1);
});

it('shows errors with a retry button', async () => {
  fetchPage
    .mockRejectedValueOnce(new ApiError(0, 'network_error', "Can't reach the server."))
    .mockResolvedValueOnce(page(['Alpha']));
  await renderList();

  expect(await screen.findByText("Can't reach the server.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

  expect(await screen.findByText('Alpha')).toBeOnTheScreen();
});
