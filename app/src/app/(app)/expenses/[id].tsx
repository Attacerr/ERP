import { useLocalSearchParams } from 'expo-router';
import { ExpenseFormScreen } from '@/features/expenses/ExpenseFormScreen';

export default function ExpenseRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ExpenseFormScreen id={id} />;
}
