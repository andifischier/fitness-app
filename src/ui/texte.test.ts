import { describe, expect, it } from 'vitest';
import { KATALOG } from '../daten/katalog';
import { zustand } from '../logik/testhilfe';
import type { Einheit } from '../logik/typen';
import {
  abText, datumLang, detailText, einheitName, fortschrittZeilen, kleinerAnfang, entlastungText, feedbackOptionen, kwText, lastTeile, lastText, monatKurz,
  muskelgruppenText, naechstesMalText, rekordZeile, saetzeMitLast, saetzeText, saetzeZeile, seitStartText, zeitText,
} from './texte';

describe('kleinerAnfang', () => {
  it('macht nur den ersten Buchstaben klein', () => {
    expect(kleinerAnfang('Alle 2 Wochen')).toBe('alle 2 Wochen');
    expect(kleinerAnfang('1x pro Woche')).toBe('1x pro Woche');
  });
});

const u = (id: string) => KATALOG.uebungen.find((x) => x.id === id)!;

describe('Lastanzeige', () => {
  it('teilt die Last fürs Training in Zahl und Zusatz', () => {
    expect(lastTeile(u('kh_bankdruecken'), { last: 16 })).toEqual({ titel: 'Gewicht', gross: '16 kg', klein: 'je Hand' });
    expect(lastTeile(u('goblet_squat'), { last: 12.5 })).toEqual({ titel: 'Gewicht', gross: '12,5 kg' });
    expect(lastTeile(u('klimmzug_gewicht'), { last: 8 })).toEqual({ titel: 'Gewicht', gross: '+8 kg', klein: 'zusätzlich' });
    expect(lastTeile(u('klimmzug_band'), { bandStufe: 'mittel' })).toEqual({ titel: 'Band', gross: 'mittel', klein: 'zur Unterstützung' });
    expect(lastTeile(u('liegestuetz'), {})).toBeUndefined();
  });

  it('nennt bei unbekannter Last statt einer Zahl die Wahl im ersten Satz', () => {
    const p = { uebungId: 'kh_bankdruecken', saetze: 3, zielWdh: 8, last: 2, ergebnisse: [] };
    expect(detailText(u('kh_bankdruecken'), p)).toBe('3 × Ziel 8 · 2 kg je Hand');
    expect(detailText(u('kh_bankdruecken'), p, 'waehlen')).toBe('3 × Ziel 8 · Gewicht wählst du im 1. Satz');
    expect(detailText(u('kh_bankdruecken'), p, 'vorschlag')).toBe('3 × Ziel 8 · etwa 2 kg je Hand');
  });

  it('fasst Sätze mit gleicher Last für „Dein Verlauf“ zusammen', () => {
    expect(saetzeMitLast(u('kh_bankdruecken'), [{ wert: 10, last: 16 }, { wert: 9, last: 16 }, { wert: 8, last: 14 }]))
      .toBe('16 kg je Hand × 10, 9 · 14 kg je Hand × 8');
    expect(saetzeMitLast(u('liegestuetz'), [{ wert: 12 }, { wert: 10 }])).toBe('12, 10 Wdh.');
  });

  it('zeigt Last je nach Gerät und Zahl der Hanteln', () => {
    expect(lastText(u('kh_bankdruecken'), { last: 16 })).toBe('16 kg je Hand');
    expect(lastText(u('goblet_squat'), { last: 12.5 })).toBe('12,5 kg');
    expect(lastText(u('lh_kreuzheben'), { last: 40 })).toBe('40 kg gesamt');
    expect(lastText(u('klimmzug_gewicht'), { last: 8 })).toBe('+8 kg');
  });

  it('zeigt Bänder, unterstützende Bänder und nichts bei Körpergewicht', () => {
    const band = KATALOG.uebungen.find((x) => x.lasttyp === 'Band' && !x.unterstuetzend)!;
    expect(lastText(band, { bandStufe: 'schwer' })).toBe('Band schwer');
    expect(lastText(u('klimmzug_band'), { bandStufe: 'mittel' })).toBe('Unterstützung: Band mittel');
    expect(lastText(u('liegestuetz'), {})).toBeUndefined();
  });
});

describe('Datum und Zahlen', () => {
  it('schreibt das Datum aus', () => {
    expect(datumLang('2026-10-20T18:30:00')).toBe('Dienstag, 20. Oktober');
    expect(datumLang('2026-03-01T08:00:00')).toBe('Sonntag, 1. März');
  });

  it('nennt den Fälligkeitstag', () => {
    const jetzt = '2026-10-20T18:00:00';
    expect(abText('2026-10-20T09:00:00', jetzt)).toBe('ab heute');
    expect(abText('2026-10-19T09:00:00', jetzt)).toBe('ab heute');
    expect(abText('2026-10-21T09:00:00', jetzt)).toBe('ab morgen');
    expect(abText('2026-10-22T09:00:00', jetzt)).toBe('ab Donnerstag');
    expect(abText('2026-11-12T09:00:00', jetzt)).toBe('ab 12.11.');
  });

  it('formatiert Zeiten und Sätze mit Dezimalkomma', () => {
    expect(zeitText(725)).toBe('12:05');
    expect(saetzeText(4.5)).toBe('4,5');
    expect(saetzeText(4.24)).toBe('4');
  });

  it('fasst Muskeln zu Gruppen zusammen', () => {
    expect(muskelgruppenText(['Bizeps', 'Quadrizeps', 'Brust', 'Ruecken', 'Waden'])).toBe('Brust, Rücken, Arme, Beine');
  });
});

describe('Übungsfeedback und Abschluss', () => {
  // Entscheidung 03.12.2026: Leichter, Passt, Steigern
  it('erklärt die Buttons, bei Halteübungen in Sekunden', () => {
    expect(feedbackOptionen(false).map((o) => [o.wert, o.titel])).toEqual([['schwer', 'Leichter'], ['passend', 'Passt'], ['leicht', 'Steigern']]);
    expect(feedbackOptionen(false).map((o) => o.text)).toEqual([
      'Nächstes Mal 2 Wiederholungen weniger, wenn nötig leichter.', 'Nächstes Mal genauso.', 'Nächstes Mal schwerer, sonst 2 Wiederholungen mehr.',
    ]);
    expect(feedbackOptionen(true).map((o) => o.text)).toEqual([
      'Nächstes Mal 5 Sek. weniger, wenn nötig leichter.', 'Nächstes Mal genauso.', 'Nächstes Mal schwerer, sonst 5 Sek. mehr.',
    ]);
  });

  it('beschreibt die nächste Einheit', () => {
    const basis = { neueVariante: false, kalibrierung: false };
    expect(naechstesMalText(u('kh_bankdruecken'), { ...basis, uebungId: 'kh_bankdruecken', zielWdh: 11, last: 16 }))
      .toBe('Nächstes Mal: 16 kg je Hand, Ziel 11 je Satz.');
    expect(naechstesMalText(u('plank'), { ...basis, uebungId: 'plank', zielWdh: 45 })).toBe('Nächstes Mal: Ziel 45 Sek. je Satz.');
    expect(naechstesMalText(u('liegestuetz'), { ...basis, uebungId: 'liegestuetz', zielWdh: 8, langsam: true }))
      .toBe('Nächstes Mal: Ziel 8 je Satz. 3 Sek. absenken.');
    expect(naechstesMalText(u('klimmzug'), { ...basis, uebungId: 'klimmzug', zielWdh: 5, neueVariante: true }))
      .toBe(`Nächstes Mal: ${u('klimmzug').name}, Ziel 5 je Satz.`);
    expect(naechstesMalText(u('goblet_squat'), { ...basis, uebungId: 'goblet_squat', zielWdh: 8, neueVariante: true, kalibrierung: true }))
      .toBe(`Nächstes Mal: ${u('goblet_squat').name}, das Gewicht wählst du im ersten Satz.`);
  });

  it('zeigt Rekorde mit dem besten Satz', () => {
    const z = zustand();
    const e = {
      bloecke: [{ typ: 'einzeln', pauseSek: 90, positionen: [{ uebungId: 'kh_rudern_einarmig', saetze: 2, zielWdh: 10, last: 18,
        ergebnisse: [{ nr: 1, wdh: 10, zeit: '' }, { nr: 2, wdh: 12, last: 16, zeit: '' }] }] }],
    } as unknown as Einheit;
    expect(rekordZeile(z, e, { art: 'kraft', uebungId: 'kh_rudern_einarmig', wert: 25, bisher: 24 }))
      .toEqual({ name: u('kh_rudern_einarmig').name, wert: '18 kg × 10' });
    expect(rekordZeile(z, e, { art: 'maxTest', uebungId: 'klimmzug', wert: 9, bisher: 8 }).wert).toBe('Max-Test 9 Wdh.');
    expect(rekordZeile(z, e, { art: 'sekunden', uebungId: 'plank', wert: 50, bisher: 45 }).wert).toBe('50 Sek.');
  });
});

describe('Fortschritt und Verlauf', () => {
  it('beschriftet Monate, Wochen und den Zuwachs seit dem ersten Test', () => {
    expect(monatKurz('2026-03-05T10:00:00')).toBe('Mär');
    expect(monatKurz('2026-10-20T10:00:00')).toBe('Okt');
    expect(kwText('2026-W04')).toBe('KW 4');
    expect(seitStartText(3, 'Wdh.')).toBe('+3 seit Start');
    expect(seitStartText(15, 'Sek.')).toBe('+15 Sek. seit Start');
    expect(seitStartText(-2, 'Wdh.')).toBe('−2 seit Start');
  });

  it('erklärt Entlastungswochen', () => {
    expect(entlastungText('2026-W41', 2, false)).toBe('KW 41 nur 2 Einheiten, zählt als Entlastung.');
    expect(entlastungText('2026-W41', 1, false)).toBe('KW 41 nur 1 Einheit, zählt als Entlastung.');
    expect(entlastungText('2026-W41', 0, false)).toBe('KW 41 ohne Training, zählt als Entlastung.');
    expect(entlastungText('2026-W41', 3, true)).toBe('KW 41 Erholungswoche, zählt als Entlastung.');
  });

  it('benennt Einheiten im Verlauf', () => {
    const z = zustand({ katalog: 'voll' });
    const basis: Einheit = {
      id: 'e', woche: '2026-W43', erstelltAm: '2026-10-20T18:00:00', status: 'abgeschlossen', ortId: 'zuhause',
      fokus: 'oben', format: 'mix', geschaetzteDauerMin: 40, aufwaermen: [], bloecke: [],
    };
    expect(einheitName(z, basis)).toBe('Oberkörper');
    expect(einheitName(z, { ...basis, format: 'test' })).toBe('Testtag');
    expect(einheitName(z, { ...basis, format: 'zirkel', name: 'Kurz' })).toBe('Kurz');
    const zirkel = z.katalog.zirkel[0]!;
    expect(einheitName(z, { ...basis, format: 'zirkel', bloecke: [{ typ: 'zirkel', zirkelId: zirkel.id, pauseSek: 0, positionen: [] }] }))
      .toBe(zirkel.name);
  });

  it('fasst die Sätze einer Übung zusammen', () => {
    const satz = (nr: number, wert: { wdh?: number; sek?: number; last?: number }) => ({ nr, zeit: '', ...wert });
    expect(saetzeZeile(u('kh_bankdruecken'), {
      uebungId: 'kh_bankdruecken', saetze: 3, zielWdh: 10, last: 16, ergebnisse: [satz(1, { wdh: 12 }), satz(2, { wdh: 11 }), satz(3, { wdh: 10 })],
    })).toBe('16 kg je Hand · 12, 11, 10 Wdh.');
    expect(saetzeZeile(u('kh_bankdruecken'), {
      uebungId: 'kh_bankdruecken', saetze: 2, zielWdh: 10, last: 16, ergebnisse: [satz(1, { wdh: 15, last: 10 }), satz(2, { wdh: 10, last: 16 })],
    })).toBe('15 Wdh. mit 10 kg je Hand, 10 Wdh. mit 16 kg je Hand');
    expect(saetzeZeile(u('plank'), { uebungId: 'plank', saetze: 2, zielWdh: 30, ergebnisse: [satz(1, { sek: 35 }), satz(2, { sek: 30 })] }))
      .toBe('35, 30 Sek.');
    expect(saetzeZeile(u('liegestuetz'), { uebungId: 'liegestuetz', saetze: 1, zielWdh: 0, istMaxTest: true, ergebnisse: [satz(1, { wdh: 22 })] }))
      .toBe('22 Wdh.');
  });
});

describe('Fortschritt im ersten Satz', () => {
  it('nennt letztes Mal, heute und den nächsten Schritt', () => {
    expect(fortschrittZeilen({ inSek: false, letztesMal: 9, heute: 10, ab: 12, schritt: 'gewicht', verlauf: [] }))
      .toEqual({ jetzt: 'Letztes Mal 9 · heute 10', danach: 'Ab 12 in allen Sätzen: mehr Gewicht' });
    expect(fortschrittZeilen({ inSek: true, heute: 30, ab: 60, schritt: 'variante', naechste: 'Hollow Hold', verlauf: [] }))
      .toEqual({ jetzt: 'Erstes Mal · heute 30 Sek.', danach: 'Ab 60 Sek. in allen Sätzen: Hollow Hold' });
  });
});
