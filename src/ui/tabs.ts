import { tr } from '../sprache';

export type TabIcon = 'heute' | 'fortschritt' | 'uebungen' | 'einstellungen';

export interface Tab {
  pfad: string;
  titel: string;
  icon: TabIcon;
}

export const TABS: readonly Tab[] = [
  { pfad: '/', titel: tr('Heute', 'Today'), icon: 'heute' },
  { pfad: '/fortschritt', titel: tr('Fortschritt', 'Progress'), icon: 'fortschritt' },
  { pfad: '/uebungen', titel: tr('Übungen', 'Exercises'), icon: 'uebungen' },
  { pfad: '/einstellungen', titel: tr('Einstellungen', 'Settings'), icon: 'einstellungen' },
];
