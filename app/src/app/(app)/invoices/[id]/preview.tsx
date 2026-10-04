import { useLocalSearchParams } from 'expo-router';
import { DocumentPreviewScreen } from '@/features/sales/DocumentPreviewScreen';

export default function InvoicePreviewRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <DocumentPreviewScreen kind="invoice" id={id} />;
}
