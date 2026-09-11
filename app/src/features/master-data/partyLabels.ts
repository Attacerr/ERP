import type { PartyKind } from '@/lib/types';

export const partyLabels: Record<
  PartyKind,
  { singular: string; plural: string; emptyMessage: string }
> = {
  customers: {
    singular: 'customer',
    plural: 'Customers',
    emptyMessage: 'Add the people and companies you send quotes and invoices to.',
  },
  suppliers: {
    singular: 'supplier',
    plural: 'Suppliers',
    emptyMessage: 'Add the businesses you buy from, so you can link them to expenses.',
  },
};
