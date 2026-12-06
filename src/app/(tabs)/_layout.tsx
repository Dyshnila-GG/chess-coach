import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { C } from '../../theme';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: C.bgDark },
        headerTintColor: C.text,
        headerTitleStyle: { fontWeight: '700' },
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: C.bgDark, borderTopColor: C.border },
        tabBarActiveTintColor: C.green,
        tabBarInactiveTintColor: C.muted,
        sceneStyle: { backgroundColor: C.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Играть', tabBarIcon: ({ color, size }) => <Ionicons name="game-controller" color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="learn"
        options={{ title: 'Обучение', tabBarIcon: ({ color, size }) => <Ionicons name="school" color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: 'Профиль', tabBarIcon: ({ color, size }) => <Ionicons name="person" color={color} size={size} /> }}
      />
    </Tabs>
  );
}
