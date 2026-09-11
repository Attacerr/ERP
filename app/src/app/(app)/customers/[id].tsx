import { useLocalSearchParams } from 'expo-router';
import { PartyFormScreen } from '@/features/master-data/PartyFormScreen';

export default function EditCustomersRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PartyFormScreen kind="customers" id={id} />;
}
