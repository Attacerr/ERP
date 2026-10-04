import { useLocalSearchParams } from 'expo-router';
import { QuoteDetailScreen } from '@/features/sales/QuoteDetailScreen';

export default function QuoteRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <QuoteDetailScreen id={id} />;
}
