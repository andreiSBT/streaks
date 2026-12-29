import { router, useCanGoBack, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Platform, Pressable } from 'react-native';

import type { Theme } from '../theme';
import { Icon } from './Icon';

/**
 * Header back button for screens opened directly (a deep link or a page
 * reload on the web), where there's no history to go back through.
 */
export function HomeButton({ theme }: { theme: Theme }) {
  return (
    <Pressable
      onPress={() => router.replace('/')}
      accessibilityRole="button"
      accessibilityLabel="Back to habits"
      hitSlop={10}
      style={{ paddingRight: 8 }}
    >
      <Icon name="chevron-left" size={26} color={theme.text} />
    </Pressable>
  );
}

/** Web: names the browser tab after the focused screen ("Gym · Streaks"). */
export function useTabTitle(title?: string) {
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'web') document.title = title ? `${title} · Streaks` : 'Streaks';
    }, [title]),
  );
}

/**
 * Header options for an inner screen: its title, plus a HomeButton when
 * there's nothing to go back to. Also names the browser tab.
 */
export function useScreenHeader(theme: Theme, title: string) {
  const canGoBack = useCanGoBack();
  useTabTitle(title);
  return canGoBack ? { title } : { title, headerLeft: () => <HomeButton theme={theme} /> };
}
