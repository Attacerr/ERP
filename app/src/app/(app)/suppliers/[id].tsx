import { useLocalSearchParams } from 'expo-router';
import { PartyFormScreen } from '@/features/master-data/PartyFormScreen';

export default function EditSuppliersRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PartyFormScreen kind="suppliers" id={id} />;
}
