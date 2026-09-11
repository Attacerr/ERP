import { router, Stack } from 'expo-router';
import { HeaderButton } from '@/components/ui/HeaderButton';
import { ListRow } from '@/components/ui/ListRow';
import { ListScreen } from '@/components/list/ListScreen';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/queryClient';
import type { Party, PartyKind } from '@/lib/types';
import { useMembership } from '@/providers/AuthProvider';
import { partyLabels } from './partyLabels';

export function PartyListScreen({ kind }: { kind: PartyKind }) {
  const { organization } = useMembership();
  const labels = partyLabels[kind];
  const create = () => router.push(`/${kind}/new`);

  return (
    <>
      <Stack.Screen
        options={{
          title: labels.plural,
          headerRight: () => (
            <HeaderButton icon="add" accessibilityLabel={`New ${labels.singular}`} onPress={create} />
          ),
        }}
      />
      <ListScreen<Party>
        queryKey={queryKeys.parties(organization.id, kind)}
        fetchPage={(params) => api.parties.list(organization.id, kind, params)}
        keyExtractor={(item) => item.id}
        renderItem={(item) => (
          <ListRow
            title={item.name}
            subtitle={[item.contactName, item.email ?? item.phone, item.city]
              .filter(Boolean)
              .join(' · ')}
            muted={item.archivedAt !== null}
            onPress={() => router.push(`/${kind}/${item.id}`)}
          />
        )}
        searchPlaceholder={`Search ${labels.plural.toLowerCase()}`}
        emptyTitle={`No ${labels.plural.toLowerCase()} yet`}
        emptyMessage={labels.emptyMessage}
        emptyActionTitle={`Add ${labels.singular}`}
        onEmptyAction={create}
      />
    </>
  );
}
