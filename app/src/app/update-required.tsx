import { StyleSheet, Text } from 'react-native';
import { Banner } from '@/components/ui/Banner';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/providers/AuthProvider';
import { colors, typography } from '@/theme';

/** Shown when the API no longer supports this version of the app. */
export default function UpdateRequiredScreen() {
  const { error } = useAuth();

  return (
    <Screen contentStyle={styles.centered}>
      <Card>
        <Text style={typography.heading}>Update required</Text>
        <Text style={styles.body}>
          This version of the app is no longer supported. Install the latest version from the App
          Store or Google Play to continue.
        </Text>
        {error ? <Banner message={error} /> : null}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: {
    justifyContent: 'center',
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.textMuted,
  },
});
