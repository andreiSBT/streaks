// Ready-made habits offered on the welcome screen and in the New habit form.

import type { NewHabit } from './store';

export type Template = Omit<NewHabit, 'color'> & { color: string };

export const TEMPLATES: Template[] = [
  { name: 'Drink water', icon: '💧', color: '#3B82F6', goal: 8, unit: 'glasses' },
  { name: 'Read', icon: '📚', color: '#8B5CF6', goal: 20, unit: 'pages', timeOfDay: 'evening' },
  { name: 'Walk', icon: '🚶', color: '#22C55E', goal: 30, unit: 'min', timer: 30 },
  { name: 'Meditate', icon: '🧘', color: '#14B8A6', timer: 10, timeOfDay: 'morning' },
  { name: 'Work out', icon: '💪', color: '#EF4444', schedule: { kind: 'weekly', times: 3 } },
  { name: 'Stretch', icon: '🤸', color: '#F97316', timeOfDay: 'morning' },
  { name: 'Journal', icon: '✍️', color: '#EAB308', timeOfDay: 'evening' },
  { name: 'Eat vegetables', icon: '🥦', color: '#22C55E', goal: 3, unit: 'servings' },
  { name: 'No phone in bed', icon: '📵', color: '#EC4899', timeOfDay: 'evening' },
  { name: 'Quit smoking', icon: '🚭', color: '#EF4444', kind: 'quit' },
  { name: 'No doom-scrolling', icon: '📱', color: '#8B5CF6', kind: 'quit' },
  { name: 'No sugary drinks', icon: '🥤', color: '#F97316', kind: 'quit' },
];

/** One line describing what a template sets up, e.g. "8 glasses a day" or "Habit to quit". */
export function describeTemplate(t: Template): string {
  if (t.kind === 'quit') return 'Habit to quit';
  if (t.goal && t.goal > 1) return `${t.goal} ${t.unit ?? 'times'} a day`;
  if (t.timer) return `${t.timer}-minute timer`;
  if (t.schedule?.kind === 'weekly') return `${t.schedule.times} times a week`;
  return 'Every day';
}
