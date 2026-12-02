import { Stack } from 'expo-router';
import { TrashScreen } from '@/components/journal/trash-screen';
export default function TrashRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <TrashScreen />
    </>
  );
}
