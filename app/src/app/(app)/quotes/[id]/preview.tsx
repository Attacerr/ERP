import { useLocalSearchParams } from 'expo-router';
import { DocumentPreviewScreen } from '@/features/sales/DocumentPreviewScreen';

export default function QuotePreviewRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <DocumentPreviewScreen kind="quote" id={id} />;
}
