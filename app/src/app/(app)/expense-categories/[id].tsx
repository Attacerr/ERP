import { useLocalSearchParams } from 'expo-router';
import { CategoryFormScreen } from '@/features/expenses/CategoryScreens';

export default function ExpenseCategoryRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CategoryFormScreen id={id} />;
}
