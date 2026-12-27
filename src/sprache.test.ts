import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import katalog from '../docs/katalog.json';
import englisch from '../docs/katalog_en.json';
import { aufEnglisch } from './daten/katalog';
import { erstelleEinheit } from './logik/planung';
import { eingespielt, zustand } from './logik/testhilfe';

const speicher = (start: Record<string, string>) => {
  const werte = new Map(Object.entries(start));
  return { getItem: (k: string) => werte.get(k) ?? null, setItem: (k: string, v: string) => void werte.set(k, v) };
};

describe('Englischer Katalog', () => {
  it('übersetzt jede Übung mit gleich vielen Stichpunkten', () => {
    expect(Object.keys(englisch.uebungen)).toEqual(katalog.uebungen.map((u) => u.id));
    const texte: Record<string, { anleitung: string[] }> = englisch.uebungen;
    for (const u of katalog.uebungen) expect(texte[u.id]!.anleitung.length, u.id).toBe(u.anleitung.length);
  });

  it('übersetzt Utensilien, Zirkel und eigene Anleitungen des Aufwärmens', () => {
    expect(Object.keys(englisch.utensilien)).toEqual(katalog.utensilien.map((u) => u.id));
    expect(Object.keys(englisch.zirkel)).toEqual(katalog.zirkel.map((z) => z.id));
    const eigene = Object.entries(katalog.aufwaermen.anleitungen).filter(([, a]) => 'anleitung' in a).map(([name]) => name);
    expect(Object.keys(englisch.aufwaermen).sort()).toEqual(eigene.sort());
  });

  it('enthält keine Umlaute', () => {
    expect(JSON.stringify(englisch)).not.toMatch(/[äöüß]/i);
  });

  it('ändert die Planung nicht', () => {
    const z = eingespielt(zustand({ katalog: 'voll' }));
    const en = { ...z, katalog: aufEnglisch(z.katalog) };
    const eingabe = { jetzt: '2026-10-20T18:00:00', ortId: 'zuhause', prognose: 3, morgenWieder: false, laenger: false };
    for (const zirkelId of [undefined, ...katalog.zirkel.map((x) => x.id)]) {
      expect(erstelleEinheit(en, { ...eingabe, zirkelId }).bloecke).toEqual(erstelleEinheit(z, { ...eingabe, zirkelId }).bloecke);
    }
  });
});

describe('Sprache wählen', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it('ist ohne Auswahl Deutsch', async () => {
    vi.stubGlobal('localStorage', speicher({}));
    const { SPRACHE, tr } = await import('./sprache');
    expect(SPRACHE).toBe('de');
    expect(tr('Heute', 'Today')).toBe('Heute');
  });

  it('merkt sich die Wahl und lädt neu', async () => {
    const s = speicher({});
    const reload = vi.fn();
    vi.stubGlobal('localStorage', s);
    vi.stubGlobal('window', { location: { reload } });
    const { wechsleSprache } = await import('./sprache');
    wechsleSprache('de');
    expect(reload).not.toHaveBeenCalled();
    wechsleSprache('en');
    expect(s.getItem('fitness.sprache')).toBe('en');
    expect(reload).toHaveBeenCalledOnce();
  });

  it('zeigt Texte englisch, Zahlen und Daten in deutscher Schreibweise', async () => {
    vi.stubGlobal('localStorage', speicher({ 'fitness.sprache': 'en' }));
    const { KATALOG } = await import('./daten/katalog');
    const t = await import('./ui/texte');
    const { TABS } = await import('./ui/tabs');
    const u = (id: string) => KATALOG.uebungen.find((x) => x.id === id)!;
    expect(TABS.map((x) => x.titel)).toEqual(['Today', 'Progress', 'Exercises', 'Settings']);
    expect(u('kniebeuge').anleitung![0]).toBe('Feet shoulder-width apart, toes slightly out.');
    expect(t.lastText(u('kh_bankdruecken'), { last: 12.5 })).toBe('12,5 kg per hand');
    expect(t.lastText(u('klimmzug_band'), { bandStufe: 'schwer' })).toBe('Assistance: heavy band');
    expect(t.datumText('2026-11-30')).toBe('30.11.2026');
    expect(t.datumLang('2026-10-20T18:00:00')).toBe('Tuesday, 20 October');
    expect(t.vorgabeText(u('plank'), '30 Sek.')).toBe('30 sec');
    expect(t.vorgabeText(u('split_squat'), '10 je Seite')).toBe('10 per side');
  });

  it('übersetzt jede Aufwärmzeile erst in der Anzeige', async () => {
    vi.stubGlobal('localStorage', speicher({ 'fitness.sprache': 'en' }));
    const { aufwaermText } = await import('./ui/texte');
    expect(aufwaermText('50 Jumping Jacks')).toBe('50 Jumping Jacks');
    expect(aufwaermText('30 Sek. Kneeling Hip Flexor Stretch je Seite')).toBe('30 sec Kneeling Hip Flexor Stretch per side');
    expect(aufwaermText('8 Wdh. Dumbbell Bench Press: leichtes Gewicht')).toBe('8 Dumbbell Bench Press: light weight');
    expect(aufwaermText('8 Wdh. Dumbbell Bench Press: 7,5 kg')).toBe('8 Dumbbell Bench Press: 7,5 kg');
    expect(aufwaermText('8 Wdh. Seated Band Rows: Band extra schwer')).toBe('8 Seated Band Rows: extra heavy band');
    expect(aufwaermText('8 Wdh. Glute Bridges (Hip Thrust vom Boden)')).toBe('8 Glute Bridges (Hip Thrust from the Floor)');
  });
});
