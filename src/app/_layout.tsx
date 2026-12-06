import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { EngineHost } from '../engine/EngineHost';
import { C } from '../theme';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: C.bgDark },
            headerTintColor: C.text,
            headerTitleStyle: { fontWeight: '700' },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: C.bg },
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="game" options={{ title: 'Партия', headerBackVisible: false, gestureEnabled: false }} />
          <Stack.Screen name="analysis/[id]" options={{ title: 'Анализ партии' }} />
          <Stack.Screen name="lesson/[id]" options={{ title: 'Урок' }} />
          <Stack.Screen name="puzzles" options={{ title: 'Задачи' }} />
          <Stack.Screen name="plan" options={{ title: 'План развития' }} />
        </Stack>
        <EngineHost />
      </View>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
