// Sprache der App (Entscheidung 27.12.2026): Deutsch (Standard) oder Englisch. Sie wird auf dem Gerät
// gemerkt und beim Start einmal gelesen; ein Wechsel lädt die App neu, damit alle Texte passen.
// Jeder sichtbare Text steht als Paar im Code: tr('Deutsch', 'English').
export type Sprache = 'de' | 'en';

const SCHLUESSEL = 'fitness.sprache';

function lies(): Sprache {
  try {
    return localStorage.getItem(SCHLUESSEL) === 'en' ? 'en' : 'de';
  } catch {
    return 'de';
  }
}

export const SPRACHE: Sprache = lies();

export function tr(de: string, en: string): string {
  return SPRACHE === 'en' ? en : de;
}

export function wechsleSprache(neu: Sprache): void {
  if (neu === SPRACHE) return;
  localStorage.setItem(SCHLUESSEL, neu);
  window.location.reload();
}
