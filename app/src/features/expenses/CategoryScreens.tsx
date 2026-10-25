import { useMutation, useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { FormSection } from '@/components/ui/FormSection';
import { HeaderButton } from '@/components/ui/HeaderButton';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { ListScreen } from '@/components/list/ListScreen';
import { useArchiveRecord } from '@/features/master-data/useArchiveRecord';
import { getErrorMessage, getFieldErrors } from '@/lib/api';
import { queryKeys } from '@/lib/queryClient';
import { canManage } from '@/lib/types';
import { useMembership } from '@/providers/AuthProvider';
import { categoriesApi } from './api';
import { useInvalidateExpenses } from './hooks';
import type { ExpenseCategory } from './types';

export function CategoryListScreen() {
  const { organization } = useMembership();
  const create = () => router.push('/expense-categories/new');

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Expense categories',
          headerRight: () => (
            <HeaderButton icon="add" accessibilityLabel="New category" onPress={create} />
          ),
        }}
      />
      <ListScreen<ExpenseCategory>
        queryKey={[...queryKeys.expenseCategories(organization.id), 'list']}
        fetchPage={(params) => categoriesApi.list(organization.id, params)}
        keyExtractor={(item) => item.id}
        renderItem={(item) => (
          <ListRow
            title={item.name}
            muted={item.archivedAt !== null}
            onPress={() => router.push(`/expense-categories/${item.id}`)}
          />
        )}
        searchPlaceholder="Search categories"
        emptyTitle="No categories"
        emptyMessage="Categories group expenses on the dashboard."
        emptyActionTitle="Add category"
        onEmptyAction={create}
      />
    </>
  );
}

export function CategoryFormScreen({ id }: { id?: string }) {
  const { organization } = useMembership();
  const query = useQuery({
    queryKey: [...queryKeys.expenseCategories(organization.id), 'detail', id],
    queryFn: async () => (await categoriesApi.get(organization.id, id!)).item,
    enabled: id !== undefined,
  });

  return (
    <>
      <Stack.Screen options={{ title: id ? (query.data?.name ?? '') : 'New category' }} />
      {id === undefined ? (
        <CategoryForm />
      ) : query.data ? (
        <CategoryForm category={query.data} />
      ) : query.isError ? (
        <Screen edges={['bottom']}>
          <Banner message={getErrorMessage(query.error)} />
        </Screen>
      ) : (
        <ActivityIndicator style={{ marginTop: 48 }} />
      )}
    </>
  );
}

function CategoryForm({ category }: { category?: ExpenseCategory }) {
  const { organization, role } = useMembership();
  const invalidate = useInvalidateExpenses();
  const [name, setName] = useState(category?.name ?? '');
  const [error, setError] = useState<string | undefined>();

  const save = useMutation({
    mutationFn: () =>
      category
        ? categoriesApi.rename(organization.id, category.id, name.trim())
        : categoriesApi.create(organization.id, name.trim()),
    onSuccess: async () => {
      await invalidate();
      router.back();
    },
    onError: (err) => setError(getFieldErrors(err).name ?? getErrorMessage(err)),
  });

  const archive = useArchiveRecord({
    label: 'category',
    name: category?.name ?? '',
    archived: category?.archivedAt != null,
    setArchived: (archived) => categoriesApi.setArchived(organization.id, category!.id, archived),
    queryKey: queryKeys.expenseCategories(organization.id),
  });

  const submit = () => {
    if (!name.trim()) {
      setError('Name is required');
      return;
    }
    save.mutate();
  };

  return (
    <Screen
      edges={['bottom']}
      footer={
        <Button title={category ? 'Save' : 'Add category'} onPress={submit} loading={save.isPending} />
      }
    >
      {category?.archivedAt ? (
        <Banner tone="info" message="This category is archived and can't be chosen for new expenses." />
      ) : null}
      <FormSection>
        <TextField
          label="Name"
          value={name}
          onChangeText={(text) => {
            setName(text);
            setError(undefined);
          }}
          error={error}
          placeholder="e.g. Subcontractors"
          maxLength={60}
          autoCapitalize="sentences"
        />
      </FormSection>
      {category && canManage(role) ? (
        <Button
          title={category.archivedAt ? 'Restore category' : 'Archive category'}
          variant={category.archivedAt ? 'secondary' : 'danger'}
          onPress={archive.confirm}
          loading={archive.pending}
        />
      ) : null}
    </Screen>
  );
}
