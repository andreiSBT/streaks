// Shared motion presets, so every transition in the app has the same feel.
// Reanimated's layout animations run on iOS, Android and the web, and follow
// the system "reduce motion" setting by default.

import { Easing, FadeIn, FadeInDown, FadeOut, FadeOutDown, LinearTransition, ZoomIn } from 'react-native-reanimated';

// Ease-out cubic, written as a bezier because that's the form the web supports.
const ease = Easing.bezier(0.33, 1, 0.68, 1);

/** Something appearing in place: a row, a message, a section. */
export const enter = FadeIn.duration(220).easing(ease);
/** Something disappearing in place. */
export const exit = FadeOut.duration(160);
/** Neighbours sliding to make room (or close a gap) when something appears, hides or moves. */
export const layout = LinearTransition.duration(240).easing(ease);
/** Bars that rise from the bottom of the screen. */
export const riseIn = FadeInDown.duration(240).easing(ease);
export const sinkOut = FadeOutDown.duration(180);
/** Dialogs. */
export const popIn = ZoomIn.springify().damping(16).stiffness(220);
