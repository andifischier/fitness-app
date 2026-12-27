// Sprache wählen, in den Einstellungen und im ersten Schritt des Onboardings (Entscheidung 27.12.2026).
// Titel und Optionen sind in beiden Sprachen gleich, damit man immer zurückfindet.
import { SPRACHE, wechsleSprache } from '../sprache';
import { Auswahl, Karte } from './bausteine';

const SPRACHEN = [{ wert: 'de', text: 'Deutsch' }, { wert: 'en', text: 'English' }] as const;

export function SprachKarte() {
  return (
    <Karte titel="Sprache / Language">
      <Auswahl optionen={SPRACHEN} wert={SPRACHE} spalten={2} onChange={wechsleSprache} />
    </Karte>
  );
}
