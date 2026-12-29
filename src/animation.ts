import { Platform } from 'react-native';

/** The native animation driver exists only on iOS/Android; on the web it logs a warning and falls back anyway. */
export const nativeDriver = Platform.OS !== 'web';
