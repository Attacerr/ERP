import { useLocalSearchParams } from 'expo-router';
import { DocumentEditorScreen } from '@/features/sales/DocumentEditorScreen';

export default function EditInvoiceRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <DocumentEditorScreen kind="invoice" id={id} />;
}
