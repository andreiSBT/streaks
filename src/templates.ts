// Ready-made habits offered on the welcome screen and in the New habit form.

import { t as tr, tn } from './i18n.ts';
import type { NewHabit } from './store';

export type Template = Omit<NewHabit, 'color'> & { color: string };

/** The templates, with names and units in the current language (stored on the habit as added). */
export const templates = (): Template[] => [
  { name: tr('Drink water'), icon: '💧', color: '#3B82F6', goal: 8, unit: tr('glasses') },
  { name: tr('Read'), icon: '📚', color: '#8B5CF6', goal: 20, unit: tr('pages'), timeOfDay: 'evening' },
  { name: tr('Walk'), icon: '🚶', color: '#22C55E', goal: 30, unit: tr('min'), timer: 30 },
  { name: tr('Meditate'), icon: '🧘', color: '#14B8A6', timer: 10, timeOfDay: 'morning' },
  { name: tr('Work out'), icon: '💪', color: '#EF4444', schedule: { kind: 'weekly', times: 3 } },
  { name: tr('Stretch'), icon: '🤸', color: '#F97316', timeOfDay: 'morning' },
  { name: tr('Journal'), icon: '✍️', color: '#EAB308', timeOfDay: 'evening' },
  { name: tr('Eat vegetables'), icon: '🥦', color: '#22C55E', goal: 3, unit: tr('servings') },
  { name: tr('No phone in bed'), icon: '📵', color: '#EC4899', timeOfDay: 'evening' },
  { name: tr('Quit smoking'), icon: '🚭', color: '#EF4444', kind: 'quit' },
  { name: tr('No doom-scrolling'), icon: '📱', color: '#8B5CF6', kind: 'quit' },
  { name: tr('No sugary drinks'), icon: '🥤', color: '#F97316', kind: 'quit' },
];

/** One line describing what a template sets up, e.g. "8 glasses a day" or "Habit to quit". */
export function describeTemplate(t: Template): string {
  if (t.kind === 'quit') return tr('Habit to quit');
  if (t.goal && t.goal > 1) return tn(t.goal, '{n} {unit} a day', '{n} {unit} a day', { unit: t.unit ?? tr('times') });
  if (t.timer) return tn(t.timer, '{n}-minute timer', '{n}-minute timer');
  if (t.schedule?.kind === 'weekly') return tn(t.schedule.times, 'Once a week', '{n} times a week');
  return tr('Every day');
}
