import { Stack } from 'expo-router';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';
import { ScreenError } from '@/components/ScreenError';

let shouldThrow = true;

function FlakyScreen(): React.JSX.Element {
  if (shouldThrow) throw new Error('Kaboom');
  return <Text>Loaded fine</Text>;
}

beforeEach(() => {
  shouldThrow = true;
  // React logs caught render errors; keep the test output readable.
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.mocked(console.error).mockRestore();
});

it('shows the fallback when a screen crashes and recovers on retry', async () => {
  await renderRouter({
    _layout: () => <Stack unstable_screenErrorBoundary={ScreenError} />,
    index: FlakyScreen,
  });

  expect(await screen.findByText('Something went wrong')).toBeOnTheScreen();
  // The error message is only shown in development builds (__DEV__ is true in Jest).
  expect(screen.getByText('Kaboom')).toBeOnTheScreen();

  shouldThrow = false;
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

  expect(await screen.findByText('Loaded fine')).toBeOnTheScreen();
});
