import { describe, expect, it } from 'vitest';
import { isoWoche, plusTage, wocheVerschoben } from './datum';
import { dosisProMuskel, erstelleEinheit, startfragen, wochenziele } from './planung';
import {
  muskelTrend, erholungswocheAngebot, maxTestFaellig, naechsteLast, neueRekorde, offeneWochenabschluesse, schliesseEinheitAb,
  werteUebungAus, wochenabschluss,
} from './progression';
import { MONTAG, ort, setzePrognose, TESTTAG, zeitpunkt, zustand } from './testhilfe';
import {
  MUSKELN, type AppZustand, type Einheit, type Feedback, type Muskel, type Ort, type Position, type VarianteZustand, type Woche,
} from './typen';
import { e1rm } from './verlauf';

const MO = zeitpunkt(0, 18);
const voll = (opt: Parameters<typeof zustand>[0] = {}) => zustand({ katalog: 'voll', ...opt });
const uebung = (z: AppZustand, id: string) => z.katalog.uebungen.find((u) => u.id === id)!;
const variante = (uebungId: string, werte: Partial<VarianteZustand>): VarianteZustand =>
  ({ uebungId, zielWdh: 8, seitSteigerung: 5, schwerSerie: 0, ...werte });
const position = (uebungId: string, zielWdh: number, saetze: number[], werte: Partial<Position> = {}): Position => ({
  uebungId, saetze: saetze.length, zielWdh, ...werte,
  ergebnisse: saetze.map((wdh, i) => ({ nr: i + 1, wdh, ...(werte.last !== undefined ? { last: werte.last } : {}), zeit: MO })),
});
const zeitPosition = (uebungId: string, zielWdh: number, sek: number[], feedback: Feedback): Position => ({
  uebungId, saetze: sek.length, zielWdh, feedback, ergebnisse: sek.map((s, i) => ({ nr: i + 1, sek: s, zeit: MO })),
});
const ids = (e: Einheit) => e.bloecke.flatMap((b) => b.positionen.map((p) => p.uebungId));
const null10 = () => Object.fromEntries(MUSKELN.map((m) => [m, 0])) as Record<Muskel, number>;

// Führt eine Einheit vollständig durch: jeder Satz trifft das Ziel, Feedback „passend“.
function fuehreDurch(z: AppZustand, e: Einheit, jetzt: string, extra: Partial<Einheit> = {},
  satz: (p: Position) => { wdh?: number; sek?: number } = (p) => ({ wdh: p.zielWdh || 10 })): AppZustand {
  const bloecke = e.bloecke.map((b) => ({
    ...b,
    positionen: b.positionen.map((p) => ({
      ...p, feedback: 'passend' as const,
      ergebnisse: Array.from({ length: b.typ === 'zirkel' ? 1 : p.saetze }, (_, i) => ({
        nr: i + 1, ...satz(p), ...(p.last !== undefined ? { last: p.last } : {}), zeit: jetzt,
      })),
    })),
  }));
  return schliesseEinheitAb(z, { ...e, bloecke, gestartetAm: jetzt, ...extra }, plusTage(jetzt, 0.03));
}

const plane = (z: AppZustand, jetzt: string, extra: Partial<Parameters<typeof erstelleEinheit>[1]> = {}) =>
  erstelleEinheit(z, { jetzt, ortId: 'zuhause', prognose: 3, morgenWieder: false, laenger: false, ...extra });

describe('Nächste Last', () => {
  const o = ort(['KH']);
  it('nächsthöhere und nächstniedrigere Last im Raster, null am Ende', () => {
    const u = uebung(zustand(), 'kh_curls');
    expect(naechsteLast(o, u, 10, 1)).toBe(12);
    expect(naechsteLast(o, u, 10, -1)).toBe(8);
    expect(naechsteLast(o, u, 11, 1)).toBe(12);
    expect(naechsteLast(o, u, 24, 1)).toBeNull();
    expect(naechsteLast(o, u, 2, -1)).toBeNull();
  });

  it('Langhantel: kleinste mögliche Last über der aktuellen', () => {
    const lh: Ort = { id: 'lh', name: 'lh', standard: true, equipment: [{ utensilId: 'LH', langhantel: { stangeKg: 20, scheiben: [{ kg: 5, paare: 1 }, { kg: 2.5, paare: 1 }] } }] };
    const u = uebung(voll(), 'lh_kreuzheben');
    expect(naechsteLast(lh, u, 20, 1)).toBe(25);
    expect(naechsteLast(lh, u, 30, 1)).toBe(35);
    expect(naechsteLast(lh, u, 35, 1)).toBeNull();
  });
});

describe('Progression mit Last (Kraftschätzung)', () => {
  const mit = (v: VarianteZustand) => ({ ...zustand(), varianten: [v] });
  const kh = 'kh_bankdruecken'; // Bereich 8 bis 12, Raster 2, 4, … 24

  // Seit 03.12.2026 (Entscheidung): „Passt“ hält das Ziel, „Steigern“ +2 oder das nächste Gewicht. Ein Wunsch
  // zählt für die Kraftschätzung mit der Reserve von „passend“ (2).
  it('„Steigern“: Ziel +2, wenn das nächste Gewicht noch zu schwer ist; „Passt“ hält das Ziel; e1RM geglättet', () => {
    const z = mit(variante(kh, { last: 16, zielWdh: 9, e1rm: 22 }));
    const { variante: v } = werteUebungAus(z, position(kh, 9, [9, 9, 9], { last: 16, feedback: 'leicht', wunsch: true }), MO, 'zuhause');
    expect(v.e1rm).toBeCloseTo(0.5 * 22 + 0.5 * e1rm(16, 9, 2));
    expect(v).toMatchObject({ last: 16, zielWdh: 10 });   // 9 + 2 = 11, gerade Zahl: 10
    expect(werteUebungAus(z, position(kh, 9, [9, 9, 9], { last: 16, feedback: 'passend', wunsch: true }), MO, 'zuhause').variante)
      .toMatchObject({ last: 16, zielWdh: 9 });
    const knapp = mit(variante(kh, { last: 16, zielWdh: 9, e1rm: 16 * (1 + 9 / 30) }));
    expect(werteUebungAus(knapp, position(kh, 9, [9], { last: 16, feedback: 'passend' }), MO, 'zuhause').variante.zielWdh).toBe(9);
  });

  it('„zu leicht“: sofort eine Gewichtsstufe mehr, wenn die Schätzung dort U − 1 zulässt (Entscheidung 30.10.2026)', () => {
    const z = mit(variante(kh, { last: 16, zielWdh: 8, e1rm: 25 }));
    const { variante: v } = werteUebungAus(z, position(kh, 8, [8, 8], { last: 16, feedback: 'leicht' }), MO, 'zuhause');
    // Schätzung bei 18 kg: 7 Wdh. im letzten Satz; 2er-Schritte (Entscheidung 09.11.2026): gerade Zahl darunter
    expect(v).toMatchObject({ last: 18, zielWdh: 6, seitSteigerung: 0 });
  });

  it('„Steigern“ mit zu großem Gewichtssprung: Ziel +2 beim selben Gewicht', () => {
    const paare: Ort = { id: 'paare', name: 'paare', standard: true, equipment: [{ utensilId: 'KH', kurzhanteln: { modus: 'paare', gewichteKg: [16, 24] } }, { utensilId: 'BANK' }] };
    const z = { ...mit(variante(kh, { last: 16, zielWdh: 8, e1rm: 25 })), orte: [paare] };
    expect(werteUebungAus(z, position(kh, 8, [8, 8], { last: 16, feedback: 'leicht' }), MO, 'paare').variante).toMatchObject({ last: 16, zielWdh: 10 });
  });

  it('„Steigern“, wenn das Ziel über O stiege: immer das nächste Gewicht; „Passt“ bleibt', () => {
    const stark = mit(variante(kh, { last: 16, zielWdh: 12, e1rm: 24 }));
    expect(werteUebungAus(stark, position(kh, 12, [12], { last: 16, feedback: 'passend' }), MO, 'zuhause').variante)
      .toMatchObject({ last: 16, zielWdh: 12 });
    const { variante: v } = werteUebungAus(stark, position(kh, 12, [12], { last: 16, feedback: 'leicht' }), MO, 'zuhause');
    expect(v.last).toBe(18);
    expect(v.zielWdh).toBeGreaterThanOrEqual(7);
    expect(v.zielWdh).toBeLessThanOrEqual(12);
    expect(v.seitSteigerung).toBe(0);
    // Großer Sprung 16 → 20 kg: der Nutzer will steigern, also 20 kg mit dem kleinsten Ziel U − 1 (gerade: 6).
    const paare: Ort = { id: 'paare', name: 'paare', standard: true, equipment: [{ utensilId: 'KH', kurzhanteln: { modus: 'paare', gewichteKg: [16, 20] } }, { utensilId: 'BANK' }] };
    const knapp = { ...mit(variante(kh, { last: 16, zielWdh: 12, e1rm: 25.5 })), orte: [paare] };
    expect(werteUebungAus(knapp, position(kh, 12, [12], { last: 16, feedback: 'leicht' }), MO, 'paare').variante).toMatchObject({ last: 20, zielWdh: 6 });
  });

  it('letzter Satz zählt (Entscheidung 30.10.2026): gesteigert wird erst, wenn er das Ziel schafft', () => {
    const z = mit(variante(kh, { last: 16, zielWdh: 10, e1rm: 24, seitSteigerung: 4 }));
    const aus = (wdh: number[], feedback?: Feedback) =>
      werteUebungAus(z, position(kh, 10, wdh, { last: 16, ...(feedback ? { feedback } : {}) }), MO, 'zuhause').variante;
    expect(aus([10, 10, 10], 'passend')).toMatchObject({ last: 16, zielWdh: 10 });
    // Bis 2 darunter: Ziel bleibt; mehr: Ziel = Geschafftes im letzten Satz, nie unter U − 1, dann die
    // gerade Zahl darunter (2er-Schritte, Entscheidung 09.11.2026).
    expect(aus([10, 10, 9])).toMatchObject({ last: 16, zielWdh: 10 });
    expect(aus([10, 10, 8])).toMatchObject({ last: 16, zielWdh: 10 });
    expect(aus([10, 8, 7])).toMatchObject({ last: 16, zielWdh: 6 });
    expect(aus([10, 7, 5])).toMatchObject({ last: 16, zielWdh: 6 });
    // Leichter wird es erst, wenn schon der erste Satz deutlich unter dem Bereich liegt.
    expect(aus([5, 4, 4])).toMatchObject({ last: 14, zielWdh: 8 });
    // Ohne Feedback zählt der letzte Satz: fehlen dort mehr als 2, gilt „zu schwer“, bis 2 „passend“
    // (Entscheidung 30.10.2026); das Ziel steigt trotzdem erst, wenn der letzte Satz es schafft.
    expect(aus([12, 11, 7]).schwerSerie).toBe(1);
    expect(aus([12, 11, 9])).toMatchObject({ schwerSerie: 0, zielWdh: 10 });
    // „Steigern“ wirkt erst, wenn der letzte Satz das Ziel geschafft hat.
    expect(aus([10, 10, 9], 'leicht')).toMatchObject({ last: 16, zielWdh: 10 });
    expect(aus([10, 10, 10], 'leicht')).toMatchObject({ last: 16, zielWdh: 12 });
  });

  it('über O gedehnt (ältere Daten): „Passt“ hält das Ziel, „Steigern“ nimmt das schwerere Gewicht', () => {
    const z = mit(variante(kh, { last: 16, zielWdh: 14, e1rm: 22, seitSteigerung: 4 }));
    expect(werteUebungAus(z, position(kh, 14, [14, 13, 12], { last: 16 }), MO, 'zuhause').variante).toMatchObject({ last: 16, zielWdh: 14 });
    const v = werteUebungAus(z, position(kh, 14, [14, 14, 14], { last: 16, feedback: 'leicht' }), MO, 'zuhause').variante;
    expect(v.last).toBe(18);
    expect(v.seitSteigerung).toBe(0);
  });

  it('„Leichter“: 2 weniger; deutlich verfehlt oder an der Untergrenze Last − 1', () => {
    const neu = mit(variante(kh, { last: 18, zielWdh: 9, e1rm: 24, seitSteigerung: 0 }));
    expect(werteUebungAus(neu, position(kh, 9, [7], { last: 18, feedback: 'schwer' }), MO, 'zuhause').variante)
      .toMatchObject({ last: 18, zielWdh: 6 });
    const alt = mit(variante(kh, { last: 18, zielWdh: 9, e1rm: 24, seitSteigerung: 4 }));
    expect(werteUebungAus(alt, position(kh, 9, [5], { last: 18, feedback: 'schwer' }), MO, 'zuhause').variante)
      .toMatchObject({ last: 16, zielWdh: 8 });
    expect(werteUebungAus(alt, position(kh, 9, [8], { last: 18, feedback: 'schwer' }), MO, 'zuhause').variante)
      .toMatchObject({ last: 18, zielWdh: 6, schwerSerie: 1 });   // 9 − 2 = 7, gerade Zahl darunter
    // An der Untergrenze: zuerst U − 1 (gerade: 6) beim selben Gewicht, beim zweiten „Leichter“ in Folge Last − 1.
    const unten = mit(variante(kh, { last: 18, zielWdh: 8, e1rm: 24, seitSteigerung: 4 }));
    expect(werteUebungAus(unten, position(kh, 8, [8, 8], { last: 18, feedback: 'schwer' }), MO, 'zuhause').variante)
      .toMatchObject({ last: 18, zielWdh: 6 });
    const wieder = mit(variante(kh, { last: 18, zielWdh: 8, e1rm: 24, seitSteigerung: 4, schwerSerie: 1 }));
    expect(werteUebungAus(wieder, position(kh, 8, [8, 8], { last: 18, feedback: 'schwer' }), MO, 'zuhause').variante)
      .toMatchObject({ last: 16, zielWdh: 8 });
  });

  it('erster Satz verfehlt das Ziel ohne Feedback: zählt als „zu schwer“', () => {
    const z = mit(variante(kh, { last: 16, zielWdh: 10, e1rm: 22 }));
    expect(werteUebungAus(z, position(kh, 10, [9], { last: 16 }), MO, 'zuhause').variante.zielWdh).toBe(10);
  });

  it('„Steigern“, wenn die Last ausgeht: langsames Tempo, Bereich bis O + 5, dann einseitige Variante', () => {
    const klein: Ort = { id: 'klein', name: 'klein', standard: true, equipment: [{ utensilId: 'KH', kurzhanteln: { modus: 'paare', gewichteKg: [10, 12] } }] };
    const basis = { ...voll({ orte: [klein] }), muster: [{ muster: 'Huefte' as const, stufe: 5, hauptvarianten: ['kh_rdl'] }] };
    const z = (v: Partial<VarianteZustand>) => ({ ...basis, varianten: [variante('kh_rdl', { last: 12, e1rm: 30, ...v })] });
    const p = (ziel: number) => position('kh_rdl', ziel, [ziel], { last: 12, feedback: 'leicht' });
    const tempo = werteUebungAus(z({ zielWdh: 12 }), p(12), MO, 'klein');
    expect(tempo.variante).toMatchObject({ last: 12, zielWdh: 8, langsam: true });
    expect(werteUebungAus(z({ zielWdh: 12, langsam: true }), p(12), MO, 'klein').variante.zielWdh).toBe(14);
    const ende = werteUebungAus(z({ zielWdh: 17, langsam: true }), p(17), MO, 'klein');
    expect(ende.muster.hauptvarianten).toEqual(['kh_rdl_einbeinig']);
    expect(ende.variante.langsam).toBeUndefined();
  });
});

describe('Messsatz (Entscheidungen 01.11.2026)', () => {
  const mit = (v: VarianteZustand) => ({ ...zustand(), varianten: [v] });
  const kh = 'kh_bankdruecken'; // Bereich 8 bis 12

  it('Kraftschätzung aus dem Messsatz mit seiner Reserve und der Ermüdung der Sätze davor', () => {
    const z = mit(variante(kh, { last: 16, zielWdh: 10 }));
    const { variante: v } = werteUebungAus(z, position(kh, 10, [10, 10, 11], { last: 16, reserve: 2, feedback: 'passend' }), MO, 'zuhause');
    expect(v.e1rm).toBeCloseTo(e1rm(16, 11, 2 + 2));   // plus 1 Wdh. Ermüdung je Satz davor
    expect(v).toMatchObject({ last: 16, zielWdh: 10 });   // „passend“ hält das Ziel (seit 03.12.2026)
  });

  it('gemessen wird mit Ziel-Reserve: 10 Wdh. bis zum Limit sind 9 mit Reserve 1, das Ziel 10 bleibt', () => {
    const z = mit(variante(kh, { last: 16, zielWdh: 10, e1rm: e1rm(16, 10, 1) }));
    const { variante: v } = werteUebungAus(z, position(kh, 10, [10, 10, 10], { last: 16, reserve: 0, feedback: 'passend' }), MO, 'zuhause');
    expect(v).toMatchObject({ last: 16, zielWdh: 10 });
  });
});

describe('Progression ohne Last', () => {
  it('Körpergewicht: „Steigern“ +2, ab der Mitte des Bereichs die nächste Variante', () => {
    const z = { ...voll(), varianten: [variante('liegestuetz', { zielWdh: 10, bestErsterSatz: 10 })],
      muster: [{ muster: 'hDruck' as const, stufe: 4, hauptvarianten: ['liegestuetz', 'kh_bankdruecken'] }] };
    expect(werteUebungAus(z, position('liegestuetz', 10, [10, 10], { feedback: 'leicht' }), MO, 'zuhause').variante.zielWdh).toBe(12);
    const gedeckelt = { ...z, varianten: [variante('liegestuetz', { zielWdh: 12, bestErsterSatz: 9 })] };
    expect(werteUebungAus(gedeckelt, position('liegestuetz', 12, [10], { feedback: 'leicht' }), MO, 'zuhause').variante.zielWdh).toBe(12);
    expect(werteUebungAus(z, position('liegestuetz', 15, [15], { feedback: 'passend' }), MO, 'zuhause').muster.hauptvarianten)
      .toEqual(['liegestuetz', 'kh_bankdruecken']);
    const oben = werteUebungAus(z, position('liegestuetz', 15, [15], { feedback: 'leicht' }), MO, 'zuhause');
    // Seit 01.11.2026 zuerst die Zwischenstufe Pause Pushups (Stufe 4,5).
    expect(oben.muster.hauptvarianten).toEqual(['liegestuetz_pause', 'kh_bankdruecken']);
    expect(oben.muster.stufe).toBe(4);
  });

  it('Körpergewicht deutlich verfehlt: leichtere Variante am Ort (Entscheidung 30.10.2026)', () => {
    const z = { ...voll(), varianten: [variante('liegestuetz', { zielWdh: 10, bestErsterSatz: 10 })],
      muster: [{ muster: 'hDruck' as const, stufe: 4, hauptvarianten: ['liegestuetz', 'kh_bankdruecken'] }] };
    const leichter = werteUebungAus(z, position('liegestuetz', 10, [5, 4, 3]), MO, 'zuhause');
    expect(leichter.muster.hauptvarianten).toEqual(['band_brustpresse', 'kh_bankdruecken']);
    expect(leichter.variante.zielWdh).toBe(8);
    // Bricht nur der letzte Satz ein, sinkt das Ziel.
    expect(werteUebungAus(z, position('liegestuetz', 10, [10, 8, 6]), MO, 'zuhause').variante.zielWdh).toBe(6);
  });

  it('Zwischenstufe: liegt die nächste Variante 2 Stufen höher, erst langsames Absenken mit Ziel U', () => {
    // Mit Archer Pullups (Stufe 7, seit 09.11.2026) folgt direkt die nächste Variante.
    const mitArcher = { ...voll(), muster: [{ muster: 'vZug' as const, stufe: 6, hauptvarianten: ['klimmzug', 'chinup'] }] };
    const archer = werteUebungAus(mitArcher, position('klimmzug', 12, [12], { feedback: 'leicht' }), MO, 'zuhause');
    expect(archer.muster.hauptvarianten).toEqual(['archer_klimmzug', 'chinup']);
    const z = { ...voll({ einstellungen: { ausgeschlossen: ['archer_klimmzug'] } }), muster: [{ muster: 'vZug' as const, stufe: 6, hauptvarianten: ['klimmzug', 'chinup'] }] };
    const erst = werteUebungAus(z, position('klimmzug', 12, [12], { feedback: 'leicht' }), MO, 'zuhause');
    expect(erst.variante).toMatchObject({ zielWdh: 4, langsam: true });
    expect(erst.muster.hauptvarianten).toEqual(['klimmzug', 'chinup']);
    const danach = werteUebungAus({ ...z, varianten: [erst.variante] }, position('klimmzug', 12, [12], { feedback: 'leicht', langsam: true }), MO, 'zuhause');
    expect(danach.muster.hauptvarianten).toEqual(['klimmzug_gewicht', 'chinup']);
  });

  it('Band: nächste Stufe; unterstützend das leichtere Band, danach die nächste Variante', () => {
    const z = voll();
    const band = werteUebungAus(z, position('band_rudern', 15, [15], { bandStufe: 'mittel', feedback: 'leicht' }), MO, 'zuhause');
    expect(band.variante).toMatchObject({ bandStufe: 'schwer', zielWdh: 10, seitSteigerung: 0 });
    const unterstuetzt = werteUebungAus(z, position('klimmzug_band', 12, [12], { bandStufe: 'schwer', feedback: 'leicht' }), MO, 'zuhause');
    expect(unterstuetzt.variante.bandStufe).toBe('mittel');
    const mz = { ...z, muster: [{ muster: 'vZug' as const, stufe: 4, hauptvarianten: ['klimmzug_band'] }] };
    const leichteste = werteUebungAus(mz, position('klimmzug_band', 12, [12], { bandStufe: 'leicht', feedback: 'leicht' }), MO, 'zuhause');
    expect(leichteste.muster.hauptvarianten).toEqual(['chinup']);
  });

  it('Halteübung: „Passt“ bleibt, „Steigern“ +5 Sek., „Leichter“ −5 Sek., über O die nächste Variante', () => {
    const z = { ...voll(), muster: [{ muster: 'Rumpf' as const, stufe: 2, hauptvarianten: ['plank'] }] };
    expect(werteUebungAus(z, zeitPosition('plank', 30, [30], 'passend'), MO, 'zuhause').variante.zielWdh).toBe(30);
    expect(werteUebungAus(z, zeitPosition('plank', 30, [30], 'leicht'), MO, 'zuhause').variante.zielWdh).toBe(35);
    expect(werteUebungAus(z, zeitPosition('plank', 30, [30], 'schwer'), MO, 'zuhause').variante.zielWdh).toBe(25);
    // Nächste Stufe (3): derselbe Lasttyp zuerst (Flutter Kicks, seit 09.11.2026)
    expect(werteUebungAus(z, zeitPosition('plank', 60, [60], 'leicht'), MO, 'zuhause').muster.hauptvarianten).toEqual(['flutter_kicks']);
    // Bei anderem Lasttyp gilt die Rangfolge Last vor Band
    const ohne = { ...z, einstellungen: [{ ...z.einstellungen[0]!, ausgeschlossen: ['flutter_kicks'] }] };
    expect(werteUebungAus(ohne, zeitPosition('plank', 60, [60], 'leicht'), MO, 'zuhause').muster.hauptvarianten).toEqual(['kh_russian_twist']);
  });

  it('Musterstufe steigt mit der schwersten im Zielbereich bewältigten Variante', () => {
    const z = { ...voll(), muster: [{ muster: 'hDruck' as const, stufe: 4, hauptvarianten: [] }] };
    expect(werteUebungAus(z, position('liegestuetz_fuesse_erhoeht', 8, [9], { feedback: 'passend' }), MO, 'zuhause').muster.stufe).toBe(5);
    expect(werteUebungAus(z, position('liegestuetz_fuesse_erhoeht', 8, [6], { feedback: 'schwer' }), MO, 'zuhause').muster.stufe).toBe(4);
  });
});

describe('Abschluss einer Einheit', () => {
  it('schreibt Varianten, Hauptvarianten, Muskeln und Woche fort', () => {
    let z = setzePrognose(zustand(), MO, 3);
    const e = plane(z, MO);
    z = fuehreDurch(z, e, MO);
    const woche = z.wochen.find((w) => w.id === isoWoche(MO))!;
    expect(woche.einheiten).toBe(1);
    expect(woche.erledigt).toEqual(dosisProMuskel(z, z.einheiten[0]!));
    expect(woche.ziele.Brust).toBe(12);
    expect(z.einheiten[0]).toMatchObject({ status: 'abgeschlossen', gestartetAm: MO });
    expect(z.varianten.map((v) => v.uebungId).sort()).toEqual([...new Set(ids(e))].sort());
    expect(z.muster.find((m) => m.muster === 'hDruck')!.hauptvarianten).toEqual(['kh_bankdruecken', 'kh_schraegbank']);
    expect(z.muskeln.find((m) => m.muskel === 'Brust')).toMatchObject({ letzteBelastung: MO, letzteSchwer: false });
    expect(z.zyklen).toEqual([{ nr: 1, start: MO }]);
  });

  it('„zu schwer“ verlängert die Erholung der Primärmuskeln; die nächste Einheit zeigt die neuen Ziele', () => {
    const z0 = setzePrognose(zustand(), MO, 3);
    const e = plane(z0, MO);
    const schwer = { ...e, bloecke: e.bloecke.map((b) => ({ ...b, positionen: b.positionen.map((p) => ({ ...p })) })) };
    const z = fuehreDurch(z0, schwer, MO);
    const mitSchwer = schliesseEinheitAb(z0, {
      ...z.einheiten[0]!, bloecke: z.einheiten[0]!.bloecke.map((b) => ({ ...b, positionen: b.positionen.map((p) => (p.uebungId === 'kh_bankdruecken' ? { ...p, feedback: 'schwer' as const } : p)) })),
    }, MO);
    expect(mitSchwer.muskeln.find((m) => m.muskel === 'Brust')!.letzteSchwer).toBe(true);
    expect(mitSchwer.muskeln.find((m) => m.muskel === 'Ruecken')!.letzteSchwer).toBe(false);
    const naechste = plane(z, zeitpunkt(2, 18));
    const bank = naechste.bloecke.flatMap((b) => b.positionen).find((p) => p.uebungId === 'kh_bankdruecken' || p.uebungId === 'kh_schraegbank')!;
    expect(bank.zielWdh).toBe(z.varianten.find((v) => v.uebungId === bank.uebungId)?.zielWdh ?? 8);
  });

  it('Max-Test landet im Verlauf; Ergebnis über dem Bereich hebt Musterstufe und Variante', () => {
    let z = voll({ maxTests: [] });
    z = { ...z, muster: [{ muster: 'hDruck', stufe: 4, hauptvarianten: ['liegestuetz', 'kh_bankdruecken'] }] };
    const e = plane(setzePrognose(z, MO, 3), MO);
    expect(e.bloecke[0]!.positionen[0]).toMatchObject({ uebungId: 'liegestuetz', istMaxTest: true, saetze: 1 });
    const fertig = fuehreDurch(setzePrognose(z, MO, 3), e, MO, {}, (p) => ({ wdh: p.istMaxTest ? 22 : p.zielWdh }));
    expect(fertig.maxTests).toHaveLength(1);
    expect(fertig.maxTests[0]).toMatchObject({ muster: 'hDruck', uebungId: 'liegestuetz', ergebnis: 22, einheit: 'Wdh.' });
    // Seit 03.12.2026 bis zu 4 im Wechsel: die Pause Pushups ersetzen die Liegestütze, die Auswahl wird aufgefüllt.
    const hDruck = fertig.muster.find((m) => m.muster === 'hDruck')!;
    expect(hDruck.stufe).toBe(4.5);
    expect(hDruck.hauptvarianten).toContain('liegestuetz_pause');
    expect(hDruck.hauptvarianten).toContain('kh_bankdruecken');
    expect(hDruck.hauptvarianten).not.toContain('liegestuetz');
  });

  it('Zirkel: Ergebnis mit Zeit je Zirkel und Ort; Bestzeit als Rekord', () => {
    const z0 = voll();
    const e = plane(z0, MO, { zirkelId: 'fundament' });
    const z1 = fuehreDurch(z0, e, MO, { beendetAm: plusTage(MO, 20 / 1440) });
    expect(z1.zirkelErgebnisse).toEqual([expect.objectContaining({ zirkelId: 'fundament', ortId: 'zuhause', zeitSek: 1200 })]);
    const zweite = { ...plane(z1, zeitpunkt(2, 18), { zirkelId: 'fundament' }), gestartetAm: zeitpunkt(2, 18), beendetAm: plusTage(zeitpunkt(2, 18), 18 / 1440) };
    expect(neueRekorde(z1, zweite)).toEqual([{ art: 'zirkel', zirkelId: 'fundament', wert: 1080, bisher: 1200 }]);
  });

  it('Rekorde: neuer Bestwert der Kraftschätzung und des ersten Satzes', () => {
    const z0 = setzePrognose(zustand(), MO, 3);
    const erste = plane(z0, MO);
    const z1 = fuehreDurch(z0, erste, MO);
    // Dieselben Übungen noch einmal (die Planung wechselt sonst A und B ab).
    const zweite = { ...erste, id: 'zweite', erstelltAm: zeitpunkt(3, 18) };
    const besser = { ...zweite, bloecke: zweite.bloecke.map((b) => ({ ...b, positionen: b.positionen.map((p) => ({
      ...p, feedback: 'passend' as const, ergebnisse: [{ nr: 1, wdh: p.zielWdh + 3, ...(p.last ? { last: p.last } : {}), zeit: zeitpunkt(3, 18) }],
    })) })) };
    const rekorde = neueRekorde(z1, besser);
    expect(rekorde.length).toBeGreaterThan(0);
    expect(rekorde.every((r) => r.wert > r.bisher)).toBe(true);
    expect(rekorde.some((r) => r.art === 'kraft')).toBe(true);
  });
});

describe('Max-Test-Fälligkeit', () => {
  const amTag = (tage: number, z = voll()) => maxTestFaellig(z, plusTage(MONTAG, tage), 'zuhause');

  it('ohne bisherigen Test sofort (Entscheidung 20.10.2026), danach frühestens nach 21 Tagen, rotierend', () => {
    expect(maxTestFaellig(voll({ maxTests: [] }), MO, 'zuhause')).toEqual({ muster: 'hDruck', uebungId: 'liegestuetz' });
    expect(amTag(19)).toBeNull();
    expect(amTag(21)).toEqual({ muster: 'hDruck', uebungId: 'liegestuetz' });
    const nachHDruck = voll({ maxTests: [...TESTTAG.filter((t) => t.muster !== 'hDruck'), { ...TESTTAG[0]!, datum: '2026-11-08T10:00:00' }] });
    expect(amTag(21, nachHDruck)).toEqual({ muster: 'vZug', uebungId: 'klimmzug' });
  });

  it('immer mit derselben Übung wie zuletzt; am Ort nicht möglich: verschoben', () => {
    const tests = [{ ...TESTTAG[0]!, uebungId: 'liegestuetz_erhoeht_haende' }, ...TESTTAG.slice(1).map((t) => ({ ...t, datum: plusTage(MONTAG, 20) }))];
    expect(maxTestFaellig(voll({ maxTests: tests }), plusTage(MONTAG, 22), 'zuhause')).toEqual({ muster: 'hDruck', uebungId: 'liegestuetz_erhoeht_haende' });
    expect(maxTestFaellig(voll({ maxTests: tests, orte: [ort(['KH'])] }), plusTage(MONTAG, 22), 'zuhause')).toBeNull();
  });

  it('bei 1 bis 2 Einheiten pro Woche erst nach 28 Tagen', () => {
    const z = (tage: number) => setzePrognose(voll(), plusTage(MONTAG, tage), 2);
    expect(maxTestFaellig(z(22), plusTage(MONTAG, 22), 'zuhause')).toBeNull();
    expect(maxTestFaellig(z(28), plusTage(MONTAG, 28), 'zuhause')).not.toBeNull();
  });

  it('nicht in Erholungswochen und nicht, solange ein beteiligter Muskel nicht erholt ist', () => {
    const tag = plusTage(MONTAG, 22);
    const erholung = setzePrognose(voll(), tag, 3);
    erholung.wochen[0]!.erholungswoche = true;
    expect(maxTestFaellig(erholung, tag, 'zuhause')).toBeNull();
    const muede = { ...voll(), muskeln: [{ muskel: 'Brust' as const, letzteBelastung: plusTage(tag, -0.5), letzteDosis: 5, letzteSchwer: false, persoenlicheGrenze: 12, gleichWochen: 0, leistung: [] }] };
    expect(maxTestFaellig(muede, tag, 'zuhause')?.muster).not.toBe('hDruck');
  });

  it('im Plan: am Anfang, ein Test pro Einheit, das getestete Muster bekommt 50 % weniger Sätze, aber mindestens 2', () => {
    const tag = plusTage(MONTAG, 22);
    const mit = plane(setzePrognose(voll(), tag, 3), tag);
    const ohne = plane(setzePrognose(voll({ maxTests: TESTTAG.map((t) => ({ ...t, datum: plusTage(tag, -1) })) }), tag, 3), tag);
    expect(mit.bloecke[0]!.positionen).toEqual([expect.objectContaining({ istMaxTest: true, uebungId: 'liegestuetz' })]);
    expect(mit.bloecke.flatMap((b) => b.positionen).filter((p) => p.istMaxTest)).toHaveLength(1);
    expect(ohne.bloecke.flatMap((b) => b.positionen).some((p) => p.istMaxTest)).toBe(false);
    const hDruckSaetze = (e: Einheit) => e.bloecke.flatMap((b) => b.positionen)
      .filter((p) => !p.istMaxTest && uebung(voll(), p.uebungId).muster === 'hDruck').reduce((s, p) => s + p.saetze, 0);
    expect(hDruckSaetze(mit)).toBeLessThanOrEqual(Math.ceil(hDruckSaetze(ohne) / 2) + 1);
    // Keine Übung mit nur 1 Satz (Entscheidung 30.10.2026)
    expect(mit.bloecke.flatMap((b) => b.positionen).filter((p) => !p.istMaxTest).every((p) => p.saetze >= 2)).toBe(true);
    expect(mit.aufwaermen.at(-1)!.uebungId).not.toBe('liegestuetz');
  });
});

describe('Trainingspause', () => {
  // Eine Einheit am Montag, dann `tage` Tage Pause.
  const nachPause = (tage: number) => {
    const z0 = setzePrognose(zustand(), MO, 3);
    const z1 = fuehreDurch(z0, plane(z0, MO), MO);
    const zurueck = plusTage(MO, tage);
    return { z1, zurueck, e: plane(setzePrognose(z1, zurueck, 3), zurueck) };
  };
  const pos = (e: Einheit, id: string) => e.bloecke.flatMap((b) => b.positionen).find((p) => p.uebungId === id);

  it('bis 7 Tage keine Anpassung', () => {
    const { z1, e, zurueck } = nachPause(7);
    expect(pos(e, 'kh_bankdruecken') ?? pos(e, 'kh_schraegbank')).toBeDefined();
    expect(wochenziele(z1, 3, 'zuhause', zurueck).Brust).toBe(12);
  });

  it('8 bis 21 Tage: erste Einheit je Muster 2 Wdh. weniger, Wochenziel 70 %', () => {
    const { z1, e, zurueck } = nachPause(10);
    for (const p of e.bloecke.flatMap((b) => b.positionen)) {
      const v = z1.varianten.find((x) => x.uebungId === p.uebungId);
      if (v) expect(p.zielWdh).toBe(Math.max(1, v.zielWdh - 2));
      if (v?.last !== undefined) expect(p.last).toBe(v.last);
    }
    expect(wochenziele(z1, 3, 'zuhause', zurueck).Brust).toBe(8);
    const z2 = fuehreDurch(setzePrognose(z1, zurueck, 3), e, zurueck);
    expect(wochenziele(z2, 3, 'zuhause', plusTage(zurueck, 1)).Brust).toBe(8);
    expect(wochenziele(z2, 3, 'zuhause', plusTage(zurueck, 7)).Brust).toBe(12);
  });

  it('über 21 Tage: zusätzlich 10 % weniger Last; Wochenziel in der zweiten Woche nur 70 %, solange die Leistung nicht zurück ist', () => {
    const z0 = setzePrognose(zustand(), MO, 3);
    const stark = { ...z0, varianten: [variante('kh_bankdruecken', { last: 20, zielWdh: 10, e1rm: 28 }), variante('kh_schraegbank', { last: 20, zielWdh: 10, e1rm: 28 })] };
    const z1 = fuehreDurch(stark, plane(stark, MO), MO);
    const zurueck = plusTage(MO, 28);
    const e = plane(setzePrognose(z1, zurueck, 3), zurueck);
    const bank = e.bloecke.flatMap((b) => b.positionen).find((p) => p.uebungId.startsWith('kh_') && uebung(z1, p.uebungId).muster === 'hDruck')!;
    const vorher = z1.varianten.find((v) => v.uebungId === bank.uebungId)!;
    expect(bank.last).toBe(Math.floor((vorher.last! * 0.9) / 2) * 2);
    // Deutlich weniger geschafft als vor der Pause: auch die zweite Woche 70 % (Entscheidung 01.11.2026).
    const schwach = (p: Position) => ({ wdh: Math.max(1, (p.zielWdh || 10) - 4) });
    const z2 = fuehreDurch(setzePrognose(z1, zurueck, 3), e, zurueck, {}, schwach);
    expect(wochenziele(z2, 3, 'zuhause', plusTage(zurueck, 7)).Brust).toBe(8);
    const z3 = fuehreDurch(setzePrognose(z2, plusTage(zurueck, 5), 3), plane(z2, plusTage(zurueck, 5)), plusTage(zurueck, 5));
    const z4 = fuehreDurch(setzePrognose(z3, plusTage(zurueck, 11), 3), plane(z3, plusTage(zurueck, 11)), plusTage(zurueck, 11));
    expect(wochenziele(z4, 3, 'zuhause', plusTage(zurueck, 12)).Brust).toBe(8);
    expect(wochenziele(z4, 3, 'zuhause', plusTage(zurueck, 14)).Brust).toBe(12);
    // Leistung schon in der ersten Einheit wieder da (mindestens 95 %): ab der zweiten Woche wieder 100 %.
    const gut = fuehreDurch(setzePrognose(z1, zurueck, 3), e, zurueck, {}, (p) => ({ wdh: (p.zielWdh || 10) + 4 }));
    expect(wochenziele(gut, 3, 'zuhause', plusTage(zurueck, 7)).Brust).toBe(12);
  });

  it('Rückkehr nach Pause: Leistung in der ersten Einheit zurück, dann gelten Ziel und Last von vorher', () => {
    const z0 = setzePrognose(zustand(), MO, 3);
    const stark = { ...z0, varianten: [variante('kh_bankdruecken', { last: 20, zielWdh: 10, e1rm: 28 }), variante('kh_schraegbank', { last: 20, zielWdh: 10, e1rm: 28 })] };
    // Zwei Einheiten vor der Pause, damit A und B je eine haben.
    const z1 = fuehreDurch(fuehreDurch(stark, plane(stark, MO), MO), plane(fuehreDurch(stark, plane(stark, MO), MO), plusTage(MO, 2)), plusTage(MO, 2));
    const zurueck = plusTage(MO, 30);
    const e = plane(setzePrognose(z1, zurueck, 3), zurueck);
    const pos = e.bloecke.flatMap((b) => b.positionen).find((p) => ['kh_bankdruecken', 'kh_schraegbank'].includes(p.uebungId)
      && z1.varianten.some((v) => v.uebungId === p.uebungId && v.last !== undefined)
      && z1.einheiten.some((x) => x.bloecke.some((b) => b.positionen.some((q) => q.uebungId === p.uebungId))))!;
    const vorher = z1.varianten.find((v) => v.uebungId === pos.uebungId)!;
    expect(pos.last).toBeLessThan(vorher.last!);
    // Mit dem leichteren Gewicht 6 Wdh. mehr als geplant: Kraftschätzung wie vorher, Werte von vorher bleiben.
    const gut = fuehreDurch(setzePrognose(z1, zurueck, 3), e, zurueck, {}, (p) => ({ wdh: (p.zielWdh || 10) + 6 }));
    expect(gut.varianten.find((v) => v.uebungId === pos.uebungId)).toMatchObject({ last: vorher.last, zielWdh: vorher.zielWdh });
    const schwach = fuehreDurch(setzePrognose(z1, zurueck, 3), e, zurueck, {}, (p) => ({ wdh: Math.max(1, (p.zielWdh || 10) - 2) }));
    expect(schwach.varianten.find((v) => v.uebungId === pos.uebungId)!.last).toBe(pos.last);
  });

  it('über 21 Tage: Körpergewicht eine Variantenstufe leichter', () => {
    const z0 = { ...setzePrognose(voll({ orte: [ort(['STANGE', 'TISCH', 'ERH'])] }), MO, 3) };
    const z1 = fuehreDurch(z0, plane(z0, MO), MO);
    const zurueck = plusTage(MO, 28);
    const vorher = new Set(z1.muster.flatMap((m) => m.hauptvarianten));
    const e = plane(setzePrognose(z1, zurueck, 3), zurueck);
    const leichter = e.bloecke.flatMap((b) => b.positionen).filter((p) => !p.istMaxTest && !vorher.has(p.uebungId));
    expect(leichter.length).toBeGreaterThan(0);
  });

  it('nur die erste Einheit je Muster nach der Pause ist leichter', () => {
    const { e, zurueck, z1 } = nachPause(10);
    const z2 = fuehreDurch(setzePrognose(z1, zurueck, 3), e, zurueck);
    const danach = plane(z2, plusTage(zurueck, 2));
    const musterNachPause = new Set(ids(e).map((id) => uebung(z2, id).muster));
    const geprueft = danach.bloecke.flatMap((b) => b.positionen).filter((p) => musterNachPause.has(uebung(z2, p.uebungId).muster));
    expect(geprueft.length).toBeGreaterThan(0);
    for (const p of geprueft) {
      const v = z2.varianten.find((x) => x.uebungId === p.uebungId);
      if (v) expect(p.zielWdh).toBe(v.zielWdh);
    }
  });
});

describe('Erholungswoche', () => {
  const woche = (id: string, werte: Partial<Woche> = {}): Woche => ({
    id, prognose: 3, einheiten: 3, ziele: null10(), erledigt: { ...null10(), Brust: 12, Ruecken: 12 },
    erholungswoche: false, laengerAngenommen: false, ausgewertet: true, ...werte,
  });

  // Seit 03.12.2026 (Entscheidung) zählt die Gesamtanstrengung nicht mehr, auch ältere Werte nicht.
  it('ältere hohe Gesamtanstrengung löst kein Angebot mehr aus', () => {
    let z = setzePrognose(zustand(), MO, 4);
    for (const [i, bewertung] of ([5, 4, 5, 4] as const).entries()) {
      const t = zeitpunkt(i * 2 > 6 ? 6 : i * 2, 8 + i);
      z = fuehreDurch(z, plane(z, t), t, { gesamtbewertung: bewertung });
    }
    const naechsterMontag = plusTage(MONTAG, 7);
    expect(erholungswocheAngebot(z, naechsterMontag)).toBeNull();
    expect(erholungswocheAngebot(z, zeitpunkt(6, 20))).toBeNull(); // Woche läuft schon
    const mild = fuehreDurch(z, plane(z, zeitpunkt(6, 19)), zeitpunkt(6, 19), { gesamtbewertung: 3 });
    expect(erholungswocheAngebot(mild, naechsterMontag)).toBeNull();
  });

  it('Leistung im Verlauf der letzten 4 Wochen bei 2 Mustern deutlich gefallen: Angebot', () => {
    // Zwei Einheiten je Woche von W39 bis W43 (die erste zählt nicht); Messsatz mit Reserve 2.
    const sitzung = (i: number, wdh: number, beide = true): Einheit => {
      const t = plusTage(MONTAG, -28 + i * 3.5);
      return {
        id: `e${i}`, woche: isoWoche(t), erstelltAm: t, gestartetAm: t, status: 'abgeschlossen', ortId: 'zuhause', fokus: 'ganz',
        format: 'klassisch', geschaetzteDauerMin: 40, aufwaermen: [],
        bloecke: [{ typ: 'einzeln', pauseSek: 90, positionen: [
          position('kh_bankdruecken', 10, [wdh], { last: 16, reserve: 2 }),
          ...(beide ? [position('klimmzug', 8, [wdh - 2], { reserve: 2 })] : []),
        ] }],
      };
    };
    const fallend = [12, 12, 12, 11, 11, 10, 10, 9, 9];
    const z = { ...zustand(), einheiten: fallend.map((w, i) => sitzung(i, w)) };
    expect(erholungswocheAngebot(z, plusTage(MONTAG, 7))).toBe('leistung');
    const nurEins = { ...z, einheiten: fallend.map((w, i) => sitzung(i, w, false)) };
    expect(erholungswocheAngebot(nurEins, plusTage(MONTAG, 7))).toBeNull();
    // Schwankung um denselben Wert ist kein Abfall.
    const rauschen = { ...z, einheiten: [10, 11, 10, 9, 10, 11, 10, 9, 10].map((w, i) => sitzung(i, w)) };
    expect(erholungswocheAngebot(rauschen, plusTage(MONTAG, 7))).toBeNull();
  });

  it('10 Wochen ohne Entlastung: Angebot; eine schwache Woche setzt es zurück', () => {
    const ids = Array.from({ length: 14 }, (_, i) => wocheVerschoben('2026-W43', -14 + i));
    const z = { ...zustand(), wochen: ids.map((id) => woche(id)) };
    expect(erholungswocheAngebot(z, MO)).toBe('zehnWochen');
    const schwach = { ...z, wochen: z.wochen.map((w, i) => (i === 10 ? woche(w.id, { erledigt: { ...null10(), Brust: 6 } }) : w)) };
    expect(erholungswocheAngebot(schwach, MO)).toBeNull();
    const kurz = { ...z, wochen: z.wochen.slice(5) };
    expect(erholungswocheAngebot(kurz, MO)).toBeNull();
    const direktNachErholung = { ...z, wochen: z.wochen.map((w, i) => (i === 13 ? { ...w, erholungswoche: true } : w)) };
    expect(erholungswocheAngebot(direktNachErholung, MO)).toBeNull();
  });

  it('In der Erholungswoche: Volumen 50 %, Last und Ziel unverändert, keine Max-Tests und Zirkel', () => {
    const z = { ...voll({ maxTests: [], einstellungen: { zirkelAnteil: '2proWoche' } }), varianten: [variante('kh_bankdruecken', { last: 16, zielWdh: 10 })] };
    const normal = setzePrognose(z, MO, 3);
    const erholung = { ...normal, wochen: normal.wochen.map((w) => ({ ...w, erholungswoche: true })) };
    expect(wochenziele(erholung, 3, 'zuhause', MO).Brust).toBe(6);
    expect(wochenziele(z, 3, 'zuhause', MO, true).Brust).toBe(6);
    const e = plane(erholung, MO);
    expect(e.bloecke.flatMap((b) => b.positionen).some((p) => p.istMaxTest)).toBe(false);
    const bank = e.bloecke.flatMap((b) => b.positionen).find((p) => p.uebungId === 'kh_bankdruecken');
    // Last gleich, 1 Wdh. mehr Reserve (Entscheidung 01.11.2026), mit 2er-Schritten 2 weniger
    // (Entscheidung 09.11.2026); nach der Einheit bleiben Ziel und Last.
    if (bank) {
      expect(bank).toMatchObject({ last: 16, zielWdh: 8 });
      const danach = fuehreDurch(erholung, e, MO);
      expect(danach.varianten.find((v) => v.uebungId === 'kh_bankdruecken')).toMatchObject({ last: 16, zielWdh: 10 });
    }
    expect(startfragen(erholung, MO)).toMatchObject({ zirkelVorschlag: false, finisherAnbieten: false });
    expect(dosisProMuskel(z, e).Brust).toBeLessThanOrEqual(dosisProMuskel(z, plane(normal, MO)).Brust);
  });
});

describe('Wochenabschluss und persönliche Volumengrenze', () => {
  // Hauptvariante kh_bankdruecken (Brust primär), zwei Einheiten je Woche von W39 bis W43 mit Messsatz
  // (Reserve 2). Die erste Einheit zählt nicht (wie ein Kalibrierungssatz); bewertet wird der Verlauf der
  // letzten 4 Wochen (W40 bis W43).
  const wochenIds = ['2026-W39', '2026-W40', '2026-W41', '2026-W42', '2026-W43'];
  const sitzung = (i: number, wdh: number, werte: Partial<Position> = {}, extra: Partial<Einheit> = {}): Einheit => {
    const start = plusTage(MONTAG, -28 + i * 3.5);
    return {
      id: `e-${i}`, woche: isoWoche(start), erstelltAm: start, gestartetAm: start, status: 'abgeschlossen', ortId: 'zuhause',
      fokus: 'ganz', format: 'klassisch', geschaetzteDauerMin: 40, aufwaermen: [], ...extra,
      bloecke: [{ typ: 'einzeln', pauseSek: 90, positionen: [position('kh_bankdruecken', 10, [wdh], { last: 16, reserve: 2, ...werte })] }],
    };
  };
  const GLEICH = [10, 10, 10, 10, 10, 10, 10, 10, 10, 10];
  const STEIGEND = [10, 10, 10, 11, 11, 12, 12, 13, 13, 14];
  const FALLEND = [13, 13, 13, 12, 12, 11, 11, 10, 10, 9];
  const aufbau = (wdh: number[], opt: { brust?: number; bewertung?: 1 | 2 | 3 | 4 | 5; grenze?: number; gleich?: number; erholung?: boolean;
    feedback?: Feedback; zuletzt?: Partial<Position> } = {}): AppZustand => ({
    ...zustand(),
    muster: [{ muster: 'hDruck', stufe: 5, hauptvarianten: ['kh_bankdruecken'] }],
    einheiten: wdh.map((w, i) => {
      const letzte = i === wdh.length - 1;
      return sitzung(i, w, letzte ? { ...(opt.feedback ? { feedback: opt.feedback } : {}), ...opt.zuletzt } : {},
        letzte && opt.bewertung ? { gesamtbewertung: opt.bewertung } : {});
    }),
    wochen: wochenIds.map((id) => ({
      id, prognose: 3, einheiten: 2, ziele: { ...null10(), Brust: 12 }, erledigt: { ...null10(), Brust: opt.brust ?? 12 },
      erholungswoche: id === '2026-W43' && !!opt.erholung, laengerAngenommen: false, ...(id !== '2026-W43' ? { ausgewertet: true } : {}),
    })),
    muskeln: [{ muskel: 'Brust', letzteDosis: 1, letzteSchwer: false, persoenlicheGrenze: opt.grenze ?? 12, gleichWochen: opt.gleich ?? 1, leistung: [] }],
  });
  const grenze = (z: AppZustand) => z.muskeln.find((m) => m.muskel === 'Brust')!;

  it('Verlauf der letzten 4 Wochen je Woche gespeichert; bei Fortschritt bleibt die Grenze', () => {
    const z = wochenabschluss(aufbau(STEIGEND, { gleich: 5, bewertung: 3 }), '2026-W43');
    expect(grenze(z)).toMatchObject({ persoenlicheGrenze: 12, gleichWochen: 6 });
    expect(grenze(z).leistung.at(-1)!.woche).toBe('2026-W43');
    expect(grenze(z).leistung.at(-1)!.wert).toBeGreaterThan(0.05);
    expect(grenze(z).leistung.at(-1)!.schwelle).toBeGreaterThanOrEqual(0.03);
    expect(z.wochen.find((w) => w.id === '2026-W43')!.ausgewertet).toBe(true);
  });

  it('Stillstand über 4 Wochen, gute Erholung und 4 Wochen seit der letzten Änderung: +2 Sätze', () => {
    expect(grenze(wochenabschluss(aufbau(GLEICH, { gleich: 3, bewertung: 3 }), '2026-W43'))).toMatchObject({ persoenlicheGrenze: 14, gleichWochen: 0 });
    expect(grenze(wochenabschluss(aufbau(GLEICH, { gleich: 2 }), '2026-W43'))).toMatchObject({ persoenlicheGrenze: 12, gleichWochen: 3 });
    expect(grenze(wochenabschluss(aufbau(GLEICH, { gleich: 3, feedback: 'schwer' }), '2026-W43')).persoenlicheGrenze).toBe(12);
    // Die Gesamtanstrengung zählt seit 03.12.2026 nicht mehr (Entscheidung): auch eine alte 4 verhindert nichts.
    expect(grenze(wochenabschluss(aufbau(GLEICH, { gleich: 3, bewertung: 4 }), '2026-W43')).persoenlicheGrenze).toBe(14);
    // Ohne genug Einheiten im Fenster gibt es keinen Verlauf und keine Änderung.
    expect(grenze(wochenabschluss(aufbau([10, 10, 10], { gleich: 3 }), '2026-W43')).persoenlicheGrenze).toBe(12);
  });

  // Entscheidung 03.12.2026: Mit der Frage „Leichter / Passt / Steigern“ kommen mehr Sätze nur nach „Steigern“.
  it('Stillstand mit „Passt“: keine zusätzlichen Sätze; nach „Steigern“ ohne Fortschritt +2', () => {
    const passt = aufbau(GLEICH, { gleich: 3, zuletzt: { wunsch: true, feedback: 'passend' } });
    expect(grenze(wochenabschluss(passt, '2026-W43')).persoenlicheGrenze).toBe(12);
    const steigern = aufbau(GLEICH, { gleich: 3, zuletzt: { wunsch: true, feedback: 'leicht' } });
    expect(grenze(wochenabschluss(steigern, '2026-W43')).persoenlicheGrenze).toBe(14);
  });

  it('Deckel: höchstens 4 Sätze über dem besten Wochenvolumen der letzten 4 Wochen', () => {
    const z = aufbau(GLEICH, { grenze: 14, brust: 10, gleich: 3 });
    expect(grenze(wochenabschluss(z, '2026-W43')).persoenlicheGrenze).toBe(14);
    const tief = aufbau(GLEICH, { grenze: 12, brust: 10, gleich: 3 });
    tief.wochen = tief.wochen.map((w) => ({ ...w, ziele: { ...w.ziele, Brust: 11 } }));
    expect(grenze(wochenabschluss(tief, '2026-W43')).persoenlicheGrenze).toBe(14);
    const knapp = aufbau(GLEICH, { grenze: 12, brust: 9, gleich: 3 });
    knapp.wochen = knapp.wochen.map((w) => ({ ...w, ziele: { ...w.ziele, Brust: 11 } }));
    expect(grenze(wochenabschluss(knapp, '2026-W43')).persoenlicheGrenze).toBe(13);
  });

  it('Verlauf deutlich gefallen: −2 Sätze, nicht unter Untergrenze + 2, höchstens alle 2 Wochen', () => {
    expect(grenze(wochenabschluss(aufbau(FALLEND), '2026-W43'))).toMatchObject({ persoenlicheGrenze: 10, gleichWochen: 0 });
    expect(grenze(wochenabschluss(aufbau(STEIGEND, { bewertung: 4 }), '2026-W43')).persoenlicheGrenze).toBe(12);
    expect(grenze(wochenabschluss(aufbau(FALLEND, { grenze: 7 }), '2026-W43')).persoenlicheGrenze).toBe(6);
    // Direkt nach einer Änderung wartet die App eine Woche.
    expect(grenze(wochenabschluss(aufbau(FALLEND, { gleich: 0 }), '2026-W43'))).toMatchObject({ persoenlicheGrenze: 12, gleichWochen: 1 });
  });

  it('Schwankungen um 1 Wdh. sind kein Abfall', () => {
    const z = wochenabschluss(aufbau([10, 11, 10, 9, 10, 11, 10, 9, 11, 9], { gleich: 1 }), '2026-W43');
    expect(grenze(z).persoenlicheGrenze).toBe(12);
  });

  it('leichteres Gewicht mit gleicher Kraft, langsames Tempo und die erste Einheit zählen nicht als Abfall', () => {
    // 12 kg × 17 + 2 ergibt etwa dieselbe Kraftschätzung wie 16 kg × 10 + 2.
    const leichter = aufbau(GLEICH.map((w, i) => (i === GLEICH.length - 1 ? 17 : w)), { zuletzt: { last: 12 } });
    expect(muskelTrend(leichter, 'Brust', '2026-W43')!.aenderung).toBeGreaterThan(-0.03);
    const langsam = aufbau([...GLEICH.slice(0, -1), 6], { zuletzt: { langsam: true } });
    expect(muskelTrend(langsam, 'Brust', '2026-W43')).toBeUndefined();
    expect(muskelTrend(aufbau([25, ...GLEICH.slice(1)]), 'Brust', '2026-W43')!.aenderung).toBeCloseTo(0, 5);
  });

  it('schwache Wochen (unter 80 % des Ziels) und Erholungswochen verändern die Grenze nicht', () => {
    expect(grenze(wochenabschluss(aufbau(FALLEND, { brust: 9 }), '2026-W43')).persoenlicheGrenze).toBe(12);
    expect(grenze(wochenabschluss(aufbau(FALLEND, { erholung: true }), '2026-W43')).persoenlicheGrenze).toBe(12);
  });

  it('läuft nur einmal je Woche; offene Wochen werden nachgeholt', () => {
    const z = aufbau(FALLEND);
    expect(offeneWochenabschluesse(z, plusTage(MONTAG, 15))).toEqual(['2026-W43']);
    expect(offeneWochenabschluesse(z, MO)).toEqual([]);
    const einmal = wochenabschluss(z, '2026-W43');
    expect(wochenabschluss(einmal, '2026-W43')).toBe(einmal);
  });

  it('Zyklus endet nach 6 Wochen oder mit einer Erholungswoche; Nebenübungen wechseln, Favoriten bleiben', () => {
    const basis = { ...voll(), zyklen: [{ nr: 1, start: plusTage(MONTAG, -35) }],
      muster: [
        { muster: 'Schulter' as const, stufe: 3, hauptvarianten: ['kh_reverse_flys'] },
        { muster: 'Trizeps' as const, stufe: 3, hauptvarianten: ['kh_trizeps_ueberkopf'] },
        { muster: 'hDruck' as const, stufe: 5, hauptvarianten: ['kh_bankdruecken', 'kh_schraegbank'] },
      ],
      wochen: [{ id: '2026-W43', prognose: 3, einheiten: 0, ziele: null10(), erledigt: null10(), erholungswoche: false, laengerAngenommen: false }] };
    const z = wochenabschluss(basis, '2026-W43');
    expect(z.zyklen).toEqual([
      { nr: 1, start: plusTage(MONTAG, -35), ende: plusTage(MONTAG, 7), grund: 'zeitablauf' },
      { nr: 2, start: plusTage(MONTAG, 7) },
    ]);
    // Getauscht wird gegen eine Variante gleicher Stufe, Varianten mit Vorrang zuerst (Seitheben).
    expect(z.muster.find((m) => m.muster === 'Schulter')!.hauptvarianten).toEqual(['kh_seitheben']);
    // Eine Variante mit Vorrang (Überkopf-Trizeps) wird nur gegen eine andere mit Vorrang getauscht (Entscheidung
    // 01.11.2026): seit 09.11.2026 gegen Überkopf-Trizeps mit Band; ohne sie bleibt sie.
    expect(z.muster.find((m) => m.muster === 'Trizeps')!.hauptvarianten).toEqual(['band_trizeps_ueberkopf']);
    const ohneBand = wochenabschluss({ ...basis, einstellungen: [{ ...basis.einstellungen[0]!, ausgeschlossen: ['band_trizeps_ueberkopf'] }] }, '2026-W43');
    expect(ohneBand.muster.find((m) => m.muster === 'Trizeps')!.hauptvarianten).toEqual(['kh_trizeps_ueberkopf']);
    expect(z.muster.find((m) => m.muster === 'hDruck')!.hauptvarianten).toEqual(['kh_bankdruecken', 'kh_schraegbank']);
    const favorit = wochenabschluss({ ...basis, einstellungen: [{ ...basis.einstellungen[0]!, favoriten: ['kh_reverse_flys'] }] }, '2026-W43');
    expect(favorit.muster.find((m) => m.muster === 'Schulter')!.hauptvarianten).toEqual(['kh_reverse_flys']);
    const frueh = wochenabschluss({ ...basis, zyklen: [{ nr: 1, start: plusTage(MONTAG, -14) }] }, '2026-W43');
    expect(frueh.zyklen).toHaveLength(1);
    const erholung = wochenabschluss({ ...basis, zyklen: [{ nr: 1, start: plusTage(MONTAG, -14) }], wochen: basis.wochen.map((w) => ({ ...w, erholungswoche: true })) }, '2026-W43');
    expect(erholung.zyklen.map((x) => x.grund)).toEqual(['erholungswoche', undefined]);
  });
});
