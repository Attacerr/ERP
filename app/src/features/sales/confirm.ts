import { Alert } from 'react-native';

/** Shows a confirmation dialog; resolves true when the action is chosen. */
export function confirm(
  title: string,
  message: string,
  actionLabel: string,
  options: { destructive?: boolean } = {},
): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        {
          text: actionLabel,
          style: options.destructive ? 'destructive' : 'default',
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
