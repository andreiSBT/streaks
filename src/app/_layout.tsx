import { Stack, router, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Celebration } from '../components/Celebration';
import { UndoToast } from '../components/UndoToast';
import { useReminders } from '../reminders';
import { StoreProvider, useStore } from '../store';
import { useTheme } from '../theme';
import { useShortcuts } from '../useShortcuts';
import { useToday } from '../useToday';

// Keep the splash up until saved habits and settings have loaded, so the
// first frame already shows the user's data in their chosen theme.
SplashScreen.preventAutoHideAsync().catch(() => {});

function ThemedStack() {
  const { loaded, habits, settings } = useStore();
  const theme = useTheme();

  const today = useToday();
  // Waits for saved data, so a reminder isn't cancelled or re-planned from an empty list.
  useReminders(loaded ? habits : null, settings.reminder, today);

  // Esc goes back on inner screens (the home screen handles its own Esc).
  const pathname = usePathname();
  useShortcuts({ escape: () => router.canGoBack() && router.back() }, pathname !== '/');

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync().catch(() => {});
  }, [loaded]);

  if (!loaded) return null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.bg },
          headerTintColor: theme.text,
          headerTitleStyle: { color: theme.text, fontWeight: '700' },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: theme.bg },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false, title: 'Streaks' }} />
        <Stack.Screen name="habit/[id]" options={{ title: 'Habit' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="insights" options={{ title: 'Insights' }} />
        <Stack.Screen name="reorder" options={{ title: 'Reorder' }} />
        <Stack.Screen name="archived" options={{ title: 'Archived' }} />
      </Stack>
      <UndoToast />
      <Celebration />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <ThemedStack />
      </StoreProvider>
    </SafeAreaProvider>
  );
}
