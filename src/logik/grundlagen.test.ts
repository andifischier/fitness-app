// Entscheidungen 09.11.2026: Steigerung in 2er-Schritten, grobe Reserve im Messsatz, leichte Tage jedes
// 3. Mal Körpergewicht statt einer Grundübung mit Gewicht.
import { describe, expect, it } from 'vitest';
import { PROGRESSION } from '../konfiguration';
import { erstelleEinheit, hauptvarianten, kgAbwechslung } from './planung';
import { satzVorgabe, schritte } from './player';
import { schliesseEinheitAb, werteUebungAus } from './progression';
import { ort, zeitpunkt, zustand } from './testhilfe';
import type { AppZustand, Einheit, Feedback, Position, VarianteZustand } from './typen';
import { einstellungenVon, uebungVon, wdhStufe } from './verlauf';

const MO = zeitpunkt(0, 18);
const KH = 'kh_bankdruecken';   // Grundübung, Bereich 8 bis 12
const variante = (uebungId: string, werte: Partial<VarianteZustand>): VarianteZustand =>
  ({ uebungId, zielWdh: 10, seitSteigerung: 5, schwerSerie: 0, ...werte });
const position = (uebungId: string, zielWdh: number, saetze: number[], werte: Partial<Position> = {}): Position => ({
  uebungId, saetze: saetze.length, zielWdh, ...werte,
  ergebnisse: saetze.map((wdh, i) => ({ nr: i + 1, wdh, ...(werte.last !== undefined ? { last: werte.last } : {}), zeit: MO })),
});
const einheit = (id: string, jetzt: string, positionen: Position[]): Einheit => ({
  id, woche: '2026-W43', erstelltAm: jetzt, gestartetAm: jetzt, beendetAm: jetzt, status: 'abgeschlossen', ortId: 'zuhause',
  fokus: 'ganz', format: 'klassisch', geschaetzteDauerMin: 40, aufwaermen: [], bloecke: [{ typ: 'einzeln', pauseSek: 90, positionen }],
});

describe('Steigerung in 2er-Schritten', () => {
  it('Ziele mit Wiederholungen sind gerade Zahlen, abgerundet; mindestens 1', () => {
    expect([wdhStufe(11), wdhStufe(10), wdhStufe(7.5), wdhStufe(3), wdhStufe(1), wdhStufe(1.5)]).toEqual([10, 10, 6, 2, 1, 1]);
  });

  // Seit 03.12.2026 (Entscheidung): „Passt“ hält das Ziel, „Steigern“ +2 (oder mehr Gewicht), „Leichter“ −2.
  it('„Passt“ hält das Ziel, „Steigern“ +2 oder mehr Gewicht, „Leichter“ −2', () => {
    expect(PROGRESSION.zielPlusSteigern).toBe(2);
    expect(PROGRESSION.zielMinusLeichter).toBe(2);
    const z = { ...zustand(), varianten: [variante(KH, { last: 16, zielWdh: 8, e1rm: 26 })] };
    const nach = (fb: Feedback, wdh = [8, 8, 8]) => werteUebungAus(z, position(KH, 8, wdh, { last: 16, feedback: fb, wunsch: true }), MO, 'zuhause').variante;
    expect(nach('passend')).toMatchObject({ zielWdh: 8, last: 16 });
    expect(nach('leicht')).toMatchObject({ zielWdh: 10, last: 16 });
    // Ziel 8 liegt schon an der Untergrenze (8 bis 12): beim ersten „Leichter“ sinkt das Ziel auf U − 1 (gerade: 6),
    // beim zweiten in Folge kommt das leichtere Gewicht.
    expect(nach('schwer')).toMatchObject({ zielWdh: 6, last: 16, schwerSerie: 1 });
    const nochmal = { ...zustand(), varianten: [variante(KH, { last: 16, zielWdh: 8, e1rm: 26, schwerSerie: 1 })] };
    expect(werteUebungAus(nochmal, position(KH, 8, [8, 8, 8], { last: 16, feedback: 'schwer', wunsch: true }), MO, 'zuhause').variante)
      .toMatchObject({ zielWdh: 8, last: 14 });
    const hoch = { ...zustand(), varianten: [variante(KH, { last: 16, zielWdh: 12, e1rm: 26 })] };
    expect(werteUebungAus(hoch, position(KH, 12, [12, 12, 12], { last: 16, feedback: 'schwer', wunsch: true }), MO, 'zuhause').variante)
      .toMatchObject({ zielWdh: 10, last: 16 });
    // Mehr geschafft und „Passt“: das Geschaffte gilt, soweit die Kraftschätzung es zulässt.
    expect(nach('passend', [10, 10, 10]).zielWdh).toBe(10);
  });

  it('ein geschafftes ungerades Ziel von früher sinkt durch das Abrunden nicht', () => {
    // Die Schätzung lässt nur 9 zu: das Ziel 9 bleibt, statt auf 8 zu fallen.
    const knapp = { ...zustand(), varianten: [variante(KH, { last: 16, zielWdh: 9, e1rm: 16 * (1 + 9 / 30) })] };
    expect(werteUebungAus(knapp, position(KH, 9, [9], { last: 16, feedback: 'passend' }), MO, 'zuhause').variante.zielWdh).toBe(9);
    // „Passt“ hält das Ziel seit 03.12.2026 (Entscheidung), auch wenn die Schätzung mehr zuließe.
    const genug = { ...zustand(), varianten: [variante(KH, { last: 16, zielWdh: 9, e1rm: 24 })] };
    expect(werteUebungAus(genug, position(KH, 9, [9], { last: 16, feedback: 'passend' }), MO, 'zuhause').variante.zielWdh).toBe(9);
  });
});

describe('Abwechslung mit Körpergewicht', () => {
  const basis = (): AppZustand => ({
    ...zustand({ katalog: 'voll', orte: [ort()] }), varianten: [variante(KH, { last: 16, zielWdh: 10, e1rm: 24 })],
    muster: [{ muster: 'hDruck', stufe: 5, hauptvarianten: [KH] }],
  });
  // `art`: n = normales Hanteltraining, k = Abwechslung mit Liegestützen
  const mitEinheiten = (z: AppZustand, art: string): AppZustand => ({
    ...z,
    einheiten: [...art].map((a, i) => einheit(`e${i}`, zeitpunkt(i, 18), [a === 'k'
      ? position('liegestuetz_fuesse_erhoeht', 10, [10, 10, 10], { abwechslungFuer: KH })
      : position(KH, 10, [10, 10, 10], { last: 16 })])),
  });
  const o = ort();
  const jetzt = zeitpunkt(6, 18);
  const kg = (z: AppZustand, id = KH) => kgAbwechslung(z, einstellungenVon(z), o, uebungVon(z, id)!, jetzt);

  it('jedes 3. Mal: nach 2 Hanteltrainings eine Körpergewichtsvariante desselben Musters', () => {
    expect(kg(mitEinheiten(basis(), ''))).toBeUndefined();
    expect(kg(mitEinheiten(basis(), 'n'))).toBeUndefined();
    const u = kg(mitEinheiten(basis(), 'nn'))!;
    expect(u).toMatchObject({ muster: 'hDruck', lasttyp: 'KG' });
    // Passend schwer: die schwerste am Ort bis zur Musterstufe 5
    expect(u.stufe).toBe(5);
    expect(kg(mitEinheiten(basis(), 'nnk'))).toBeUndefined();
    expect(kg(mitEinheiten(basis(), 'nnkn'))).toBeUndefined();
    expect(kg(mitEinheiten(basis(), 'nnknn'))).toBeDefined();
  });

  it('nur für Grundübungen mit Gewicht; die gespeicherte Variante des Musters geht vor', () => {
    const z = mitEinheiten(basis(), 'nn');
    const curls = { ...z, varianten: [...z.varianten, variante('kh_curls', { last: 10 })] };
    expect(kg(curls, 'kh_curls')).toBeUndefined();
    const gespeichert = { ...z, muster: [{ muster: 'hDruck' as const, stufe: 5, hauptvarianten: [KH], kgVariante: 'liegestuetz' }] };
    expect(kg(gespeichert)!.id).toBe('liegestuetz');
  });

  it('die Planung ersetzt die Hantelübung; die Körpergewichtsvariante wird normal gesteigert', () => {
    // Seit 03.12.2026 wechseln bis zu 4 Übungen: Die anderen kamen nach den zwei Hanteltrainings dran, so ist
    // das Bankdrücken wieder fällig.
    const z0 = mitEinheiten(basis(), 'nn');
    const andere = hauptvarianten(z0, 'hDruck', o, jetzt).map((k) => k.uebung.id).filter((id) => id !== KH);
    const z = { ...z0, einheiten: [...z0.einheiten, ...andere.map((id, i) => einheit(`a${i}`, zeitpunkt(2 + i, 18), [position(id, 10, [10, 10, 10])]))] };
    const e = erstelleEinheit(z, { jetzt, ortId: 'zuhause', prognose: 3, morgenWieder: false, laenger: false, muskeln: ['Brust'] });
    const p = e.bloecke.flatMap((b) => b.positionen).find((x) => x.abwechslungFuer === KH)!;
    expect(uebungVon(z, p.uebungId)).toMatchObject({ muster: 'hDruck', lasttyp: 'KG' });
    expect(e.bloecke.flatMap((b) => b.positionen).some((x) => x.uebungId === KH)).toBe(false);
    const fertig = { ...e, status: 'abgeschlossen' as const, gestartetAm: jetzt, bloecke: e.bloecke.map((b) => ({ ...b, positionen: b.positionen.map((x) => ({
      ...x, feedback: 'passend' as const, ergebnisse: Array.from({ length: x.saetze }, (_, i) => ({ nr: i + 1, wdh: x.zielWdh, zeit: jetzt })),
    })) })) };
    const nach = schliesseEinheitAb(z, fertig, zeitpunkt(6, 19));
    // Hantelübung unverändert, die Körpergewichtsvariante hat einen eigenen Verlauf und ist gemerkt
    expect(nach.varianten.find((v) => v.uebungId === KH)).toMatchObject({ last: 16, zielWdh: 10 });
    expect(nach.varianten.some((v) => v.uebungId === p.uebungId)).toBe(true);
    expect(nach.muster.find((m) => m.muster === 'hDruck')!.kgVarianten?.Brust).toBe(p.uebungId);
    expect(satzVorgabe(z, e, schritte(e).find((s) => e.bloecke[s.block]!.positionen[s.position] === p)!).reserve).toContain('Abwechslung');
  });
});
