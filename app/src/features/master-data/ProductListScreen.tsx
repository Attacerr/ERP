import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { HeaderButton } from '@/components/ui/HeaderButton';
import { ListRow } from '@/components/ui/ListRow';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { ListScreen } from '@/components/list/ListScreen';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/money';
import { queryKeys } from '@/lib/queryClient';
import type { Product, ProductKind } from '@/lib/types';
import { useMembership } from '@/providers/AuthProvider';

const kindOptions = [
  { value: 'all', label: 'All' },
  { value: 'product', label: 'Products' },
  { value: 'service', label: 'Services' },
] as const;

export function ProductListScreen() {
  const { organization } = useMembership();
  const [kind, setKind] = useState<ProductKind | 'all'>('all');
  const create = () => router.push('/products/new');

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Products & services',
          headerRight: () => (
            <HeaderButton icon="add" accessibilityLabel="New product or service" onPress={create} />
          ),
        }}
      />
      <ListScreen<Product>
        queryKey={[...queryKeys.products(organization.id), { kind }]}
        fetchPage={(params) =>
          api.products.list(organization.id, {
            ...params,
            kind: kind === 'all' ? undefined : kind,
          })
        }
        keyExtractor={(item) => item.id}
        renderItem={(item) => (
          <ListRow
            icon={item.kind === 'service' ? 'construct-outline' : 'cube-outline'}
            title={item.name}
            subtitle={[item.sku, `per ${item.unit}`].filter(Boolean).join(' · ')}
            trailing={formatMoney(item.unitPriceMinor, organization.currencyCode)}
            muted={item.archivedAt !== null}
            onPress={() => router.push(`/products/${item.id}`)}
          />
        )}
        filters={<SegmentedControl options={kindOptions} value={kind} onChange={setKind} />}
        searchPlaceholder="Search by name or SKU"
        emptyTitle="No products or services yet"
        emptyMessage="Add what you sell so you can reuse it on quotes and invoices."
        emptyActionTitle="Add product or service"
        onEmptyAction={create}
      />
    </>
  );
}
