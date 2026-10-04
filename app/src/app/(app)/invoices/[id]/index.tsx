import { useLocalSearchParams } from 'expo-router';
import { InvoiceDetailScreen } from '@/features/sales/InvoiceDetailScreen';

export default function InvoiceRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <InvoiceDetailScreen id={id} />;
}
