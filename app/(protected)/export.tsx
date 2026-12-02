import { Stack } from 'expo-router';
import { ExportScreen } from '@/components/journal/export-screen';
export default function ExportRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <ExportScreen />
    </>
  );
}
