import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import { getErrorMessage } from '@/lib/api';

interface ArchiveOptions {
  /** e.g. "customer" */
  label: string;
  name: string;
  archived: boolean;
  setArchived: (archived: boolean) => Promise<unknown>;
  /** Query key to invalidate afterwards (lists and details). */
  queryKey: readonly unknown[];
}

/** Archive / restore with a confirmation dialog, then go back to the list. */
export function useArchiveRecord({ label, name, archived, setArchived, queryKey }: ArchiveOptions) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: () => setArchived(!archived),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey });
      router.back();
    },
    onError: (error) => Alert.alert(`Could not update ${label}`, getErrorMessage(error)),
  });

  const confirm = () => {
    if (archived) {
      mutation.mutate();
      return;
    }
    Alert.alert(
      `Archive ${label}?`,
      `${name} will be hidden from lists and pickers. You can restore it from the archived list.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Archive', style: 'destructive', onPress: () => mutation.mutate() },
      ],
    );
  };

  return { confirm, pending: mutation.isPending };
}
