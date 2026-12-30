import { router, useCanGoBack, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Platform, Pressable } from 'react-native';

import { t } from '../i18n';
import type { Theme } from '../theme';
import { Icon } from './Icon';
import type { PressState } from './ui';

/**
 * Header back button: goes back, or home for screens opened directly (a deep
 * link or a page reload on the web) where there's no history to go back through.
 */
export function HomeButton({ theme, canGoBack = false }: { theme: Theme; canGoBack?: boolean }) {
  return (
    <Pressable
      onPress={() => (canGoBack ? router.back() : router.replace('/'))}
      accessibilityRole="button"
      accessibilityLabel={canGoBack ? t('Back') : t('Back to habits')}
      hitSlop={10}
      style={({ hovered }: PressState) => ({ paddingRight: 8, opacity: hovered ? 0.6 : 1 })}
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
 * there's nothing to go back to. On the web the same chevron is used for
 * going back too, so the button looks the same however the screen was
 * reached. Also names the browser tab.
 */
export function useScreenHeader(theme: Theme, title: string) {
  const canGoBack = useCanGoBack();
  useTabTitle(title);
  if (canGoBack && Platform.OS !== 'web') return { title };
  return { title, headerLeft: () => <HomeButton theme={theme} canGoBack={canGoBack} /> };
}
