import * as ImagePicker from 'expo-image-picker';
import { Alert, Image, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing, typography } from '@/theme';

/** The receipt shown in the form: the saved one, a new photo, or none. */
export type ReceiptValue =
  | { kind: 'saved'; url: string | null }
  | { kind: 'new'; uri: string; mimeType: string | null | undefined }
  | null;

interface ReceiptPickerProps {
  value: ReceiptValue;
  onChange: (value: ReceiptValue) => void;
}

// Receipts only need to be legible; smaller files upload faster.
const pickerOptions: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  quality: 0.6,
  allowsEditing: false,
};

export function ReceiptPicker({ value, onChange }: ReceiptPickerProps) {
  const take = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Camera access needed',
        'Allow camera access in Settings to photograph receipts, or choose a photo instead.',
      );
      return;
    }
    handle(await ImagePicker.launchCameraAsync(pickerOptions));
  };

  const choose = async () => {
    handle(await ImagePicker.launchImageLibraryAsync(pickerOptions));
  };

  const handle = (result: ImagePicker.ImagePickerResult) => {
    const asset = result.canceled ? null : result.assets[0];
    if (asset) onChange({ kind: 'new', uri: asset.uri, mimeType: asset.mimeType });
  };

  const previewUri = value?.kind === 'new' ? value.uri : value?.kind === 'saved' ? value.url : null;

  return (
    <View style={styles.container}>
      <Text style={typography.label}>Receipt</Text>
      {value ? (
        <>
          {previewUri ? (
            <Image
              source={{ uri: previewUri }}
              style={styles.image}
              resizeMode="contain"
              accessibilityLabel="Receipt photo"
            />
          ) : (
            <View style={[styles.image, styles.missing]}>
              <Text style={typography.caption}>The receipt couldn't be loaded.</Text>
            </View>
          )}
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button title="Replace" variant="secondary" compact onPress={choose} />
            </View>
            <View style={styles.flex}>
              <Button title="Remove" variant="danger" compact onPress={() => onChange(null)} />
            </View>
          </View>
        </>
      ) : (
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button title="Take photo" variant="secondary" compact onPress={take} />
          </View>
          <View style={styles.flex}>
            <Button title="Choose photo" variant="secondary" compact onPress={choose} />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  image: {
    width: '100%',
    height: 240,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  missing: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
});
