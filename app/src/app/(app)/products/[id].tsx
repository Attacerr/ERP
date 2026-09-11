import { useLocalSearchParams } from 'expo-router';
import { ProductFormScreen } from '@/features/master-data/ProductFormScreen';

export default function EditProductRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ProductFormScreen id={id} />;
}
