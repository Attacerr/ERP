import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatDate, fromISODate, toISODate } from '@/lib/dates';
import { colors, radius, spacing, typography } from '@/theme';

interface DateFieldProps {
  label: string;
  /** YYYY-MM-DD */
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  minimumDate?: string;
}

/**
 * Shows the date and opens the platform date picker: the system dialog on
 * Android, a calendar sheet on iOS.
 */
export function DateField({ label, value, onChange, error, hint, minimumDate }: DateFieldProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => fromISODate(value));
  const minimum = minimumDate ? fromISODate(minimumDate) : undefined;

  const show = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: fromISODate(value),
        mode: 'date',
        minimumDate: minimum,
        onChange: (event: DateTimePickerEvent, date?: Date) => {
          if (event.type === 'set' && date) onChange(toISODate(date));
        },
      });
      return;
    }
    setDraft(fromISODate(value));
    setOpen(true);
  };

  return (
    <View style={styles.container}>
      <Text style={typography.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${formatDate(value)}`}
        onPress={show}
        style={[styles.trigger, error ? styles.triggerError : null]}
      >
        <Text style={styles.value}>{formatDate(value)}</Text>
        <Ionicons name="calendar-outline" size={18} color={colors.textMuted} />
      </Pressable>
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : hint ? (
        <Text style={typography.caption}>{hint}</Text>
      ) : null}

      {Platform.OS === 'ios' ? (
        <Modal
          visible={open}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setOpen(false)}
        >
          <SafeAreaView style={styles.modal} edges={['top', 'bottom']}>
            <View style={styles.modalHeader}>
              <Pressable accessibilityRole="button" onPress={() => setOpen(false)} hitSlop={12}>
                <Text style={styles.cancel}>Cancel</Text>
              </Pressable>
              <Text style={typography.heading}>{label}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  onChange(toISODate(draft));
                  setOpen(false);
                }}
                hitSlop={12}
              >
                <Text style={styles.done}>Done</Text>
              </Pressable>
            </View>
            <DateTimePicker
              value={draft}
              mode="date"
              display="inline"
              minimumDate={minimum}
              onChange={(_event, date) => date && setDraft(date)}
            />
          </SafeAreaView>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs + 2,
  },
  trigger: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  triggerError: {
    borderColor: colors.danger,
  },
  value: {
    fontSize: 16,
    color: colors.text,
  },
  error: {
    fontSize: 13,
    color: colors.danger,
  },
  modal: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.lg,
  },
  cancel: {
    fontSize: 16,
    color: colors.textMuted,
  },
  done: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.primary,
  },
});
