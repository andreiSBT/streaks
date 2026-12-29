import { router } from 'expo-router';
import { Pressable } from 'react-native';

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

/** Header options that add HomeButton only when there's nothing to go back to. */
export function homeFallback(theme: Theme) {
  return router.canGoBack() ? {} : { headerLeft: () => <HomeButton theme={theme} /> };
}
