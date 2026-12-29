import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

export type ShortcutHandlers = Record<string, () => void>;

/** The shortcuts shown in the help overlay and in Settings. */
export const SHORTCUTS: { keys: string; action: string }[] = [
  { keys: '1 – 9', action: 'Tick off (or count) habit 1–9 for today' },
  { keys: 'N', action: 'New habit' },
  { keys: 'I', action: 'Insights' },
  { keys: ',', action: 'Settings' },
  { keys: '?', action: 'Show these shortcuts' },
  { keys: 'Esc', action: 'Close, or go back' },
];

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

/**
 * Web and desktop only: calls handlers[key] on keydown (keys are lower-case
 * `event.key` values). Ignored while typing in a field or with Cmd/Ctrl/Alt held.
 */
export function useShortcuts(handlers: ShortcutHandlers, enabled = true) {
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  });

  useEffect(() => {
    if (Platform.OS !== 'web' || !enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTyping(e.target) && e.key !== 'Escape') return;
      const fn = ref.current[e.key.toLowerCase()];
      if (fn) {
        e.preventDefault();
        fn();
      }
    };
    // Capture phase: text inputs stop some keys (like Esc) from bubbling up.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [enabled]);
}
