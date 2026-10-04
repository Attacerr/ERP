import { useLocalSearchParams } from 'expo-router';
import { DocumentEditorScreen } from '@/features/sales/DocumentEditorScreen';

export default function EditQuoteRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <DocumentEditorScreen kind="quote" id={id} />;
}
