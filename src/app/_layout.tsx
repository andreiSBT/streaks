import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import Animated, { LayoutAnimationConfig } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Celebration } from '../components/Celebration';
import { LockScreen } from '../components/LockScreen';
import { t } from '../i18n';
import { enter } from '../motion';
import { UndoToast } from '../components/UndoToast';
import { useReminders } from '../reminders';
import { StoreProvider, useStore } from '../store';
import { useTheme } from '../theme';
import { useToday } from '../useToday';
import { useWidgetSync } from '../useWidgetSync';

// Keep the splash up until saved habits and settings have loaded, so the
// first frame already shows the user's data in their chosen theme.
SplashScreen.preventAutoHideAsync().catch(() => {});

/**
 * Wraps every screen. Phones already slide screens in natively; the web has
 * no screen animation, so screens fade in there. Inside, content present when
 * a screen opens appears at once, and only later changes animate.
 */
function ScreenLayout({ children }: { children: React.ReactElement }) {
  return (
    <Animated.View style={{ flex: 1 }} entering={Platform.OS === 'web' ? enter : undefined}>
      <LayoutAnimationConfig skipEntering>{children}</LayoutAnimationConfig>
    </Animated.View>
  );
}

function ThemedStack() {
  const { loaded, habits, settings, markFromReminder } = useStore();
  const theme = useTheme();

  const today = useToday();
  // Waits for saved data, so a reminder isn't cancelled or re-planned from an empty list.
  useReminders(loaded ? habits : null, settings.reminder, today, (e) => markFromReminder(e.habitId, e.date));
  useWidgetSync(loaded ? habits : null, today, settings.language);

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync().catch(() => {});
  }, [loaded]);

  if (!loaded) return null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Stack
        screenLayout={({ children }) => <ScreenLayout>{children}</ScreenLayout>}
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
        <Stack.Screen name="habit/[id]" options={{ title: t('Habit') }} />
        <Stack.Screen name="settings" options={{ title: t('Settings') }} />
        <Stack.Screen name="insights" options={{ title: t('Insights') }} />
        <Stack.Screen name="reorder" options={{ title: t('Reorder') }} />
        <Stack.Screen name="archived" options={{ title: t('Archived') }} />
        <Stack.Screen name="timer/[id]" options={{ title: t('Timer') }} />
        <Stack.Screen name="transfer" options={{ title: t('Move to another device') }} />
      </Stack>
      <UndoToast />
      <Celebration />
      <LockScreen />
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
