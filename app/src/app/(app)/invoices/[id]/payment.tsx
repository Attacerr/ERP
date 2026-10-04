import { useLocalSearchParams } from 'expo-router';
import { RecordPaymentScreen } from '@/features/sales/RecordPaymentScreen';

export default function RecordPaymentRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RecordPaymentScreen invoiceId={id} />;
}
