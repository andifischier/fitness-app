// Modus „Gezielte Ergänzung“ (Entscheidungen 02.01.2027)
import { describe, expect, it } from 'vitest';
import { isoWoche, plusTage } from './datum';
import { GEZIELT } from '../konfiguration';
import { einstellungenSchema, einheitSchema } from '../daten/schemas';
import { ergaenzungVorschlag, planeErgaenzung, type ErgaenzungEingabe } from './ergaenzung';
import { aktuellerSchritt, satzVorgabe, schritte, starte, trageSatzEin } from './player';
import { dosisProMuskel, persoenlicheGrenze } from './planung';
import { erholungswocheAngebot, schliesseEinheitAb, werteUebungAus, wochenabschluss } from './progression';
import { eingespielt, ort, zeitpunkt, zustand } from './testhilfe';
import { MUSKELN, type AppZustand, type Einheit, type Muskel, type Position } from './typen';
import { leistungswert, trainingspause, uebungVon } from './verlauf';

const jetzt = zeitpunkt(2, 18);
const voll = (einstellungen = {}, orte = [ort()]) => eingespielt(zustand({ katalog: 'voll', orte, maxTests: [], einstellungen: { modus: 'ergaenzung', ...einstellungen } }));
const eing = (muskeln: Muskel[], dauerMin = 40, extra: Partial<ErgaenzungEingabe> = {}): ErgaenzungEingabe => ({ jetzt, ortId: 'zuhause', muskeln, dauerMin, ...extra });
const BEINE: Muskel[] = ['Quadrizeps', 'Gesaess', 'HintereOS', 'Waden'];
const positionen = (e: Einheit) => e.bloecke.flatMap((b) => b.positionen);
const saetzeJe = (z: AppZustand, e: Einheit, muskeln: readonly Muskel[]) => positionen(e)
  .filter((p) => muskeln.includes(uebungVon(z, p.uebungId)!.primaer[0]!)).reduce((s, p) => s + p.saetze, 0);

describe('planeErgaenzung', () => {
  it('nie nur ein Satz: jede gewählte Muskelgruppe bekommt mindestens 3 Sätze, jede Übung 2 bis 4', () => {
    for (const z of [voll(), { ...voll(), varianten: [] }]) {
      for (const klassisch of [false, true]) for (const dauer of [15, 30, 45, 60, 90]) {
        for (const wahl of [['Brust'], ['Bizeps', 'Trizeps'], ['Bauch'], BEINE, ['Ruecken', 'Brust', ...BEINE], [...MUSKELN]] as Muskel[][]) {
          const { einheit } = planeErgaenzung(z, eing(wahl, dauer, { klassisch }));
          for (const b of GEZIELT.bereiche.filter((x) => x.muskeln.some((m) => wahl.includes(m)))) {
            const n = saetzeJe(z, einheit, b.muskeln);
            expect(n).toBeGreaterThanOrEqual(3);
            expect(n).toBeLessThanOrEqual(12 * b.gewicht);
          }
          for (const p of positionen(einheit)) {
            expect(p.saetze).toBeGreaterThanOrEqual(2);
            expect(p.saetze).toBeLessThanOrEqual(4);
            expect(p.istMaxTest).toBeUndefined();
          }
          expect(new Set(positionen(einheit).map((p) => p.uebungId)).size).toBe(positionen(einheit).length);
        }
      }
    }
  });

  it('trainiert nur gewählte Muskeln und hält die Dauer ein', () => {
    const z = voll();
    const { einheit, knapp } = planeErgaenzung(z, eing(['Brust', 'Ruecken']));
    for (const p of positionen(einheit)) expect(['Brust', 'Ruecken']).toContain(uebungVon(z, p.uebungId)!.primaer[0]);
    expect(einheit.geschaetzteDauerMin).toBeLessThanOrEqual(40);
    expect(einheit.geschaetzteDauerMin).toBeGreaterThan(20);
    expect(knapp).toBe(false);
  });

  it('gewählte Muskeln gelten als fit, auch direkt nach einem Training', () => {
    const z = voll();
    const muede = { ...z, muskeln: MUSKELN.map((muskel) => ({ muskel, letzteBelastung: zeitpunkt(2, 17), letzteDosis: 12, letzteSchwer: true, persoenlicheGrenze: 10, gleichWochen: 0, leistung: [] })) };
    expect(planeErgaenzung(muede, eing(['Brust']))).toEqual(planeErgaenzung(z, eing(['Brust'])));
  });

  it('nur ein Muskel und viel Zeit: höchstens 12 Sätze, das Training wird kürzer', () => {
    const z = voll();
    const { einheit, knapp } = planeErgaenzung(z, eing(['Bizeps'], 60));
    expect(saetzeJe(z, einheit, ['Bizeps'])).toBe(12);
    expect(einheit.geschaetzteDauerMin).toBeLessThan(40);
    expect(knapp).toBe(false);
  });

  it('Beine bekommen etwa doppelt so viel und verteilen sich auf alle Beinmuskeln', () => {
    const z = voll();
    const { einheit } = planeErgaenzung(z, eing(['Brust', ...BEINE], 60));
    const verhaeltnis = saetzeJe(z, einheit, BEINE) / saetzeJe(z, einheit, ['Brust']);
    expect(verhaeltnis).toBeGreaterThanOrEqual(1.5);
    expect(verhaeltnis).toBeLessThanOrEqual(2.5);
    for (const m of BEINE) expect(saetzeJe(z, einheit, [m])).toBeGreaterThanOrEqual(2);
  });

  it('zu viele Muskeln für die Zeit: Hinweis mit passender Dauer', () => {
    const plan = planeErgaenzung(voll(), eing([...MUSKELN], 30));
    expect(plan.knapp).toBe(true);
    expect(plan.empfohlenMin).toBeGreaterThan(30);
    expect(planeErgaenzung(voll(), eing([...MUSKELN], plan.empfohlenMin)).knapp).toBe(false);
  });

  it('ohne passende Übung am Ort wird die Muskelgruppe genannt', () => {
    const z = voll({ einschraenkungen: [{ id: 's', typ: 'muster', wert: 'Rumpf' }] });
    const plan = planeErgaenzung(z, eing(['Bauch', 'Brust']));
    expect(plan.ohneUebung).toEqual(['Bauch']);
    expect(positionen(plan.einheit).length).toBeGreaterThan(0);
  });

  it('wechselt beim nächsten Mal die Übungen', () => {
    const z = voll();
    const erste = planeErgaenzung(z, eing(['Bizeps'], 20)).einheit;
    const fertig = schliesseEinheitAb(z, durchgespielt(z, erste, 0), jetzt);
    const zweite = planeErgaenzung(fertig, eing(['Bizeps'], 20, { jetzt: zeitpunkt(4, 18) })).einheit;
    expect(positionen(zweite)[0]!.uebungId).not.toBe(positionen(erste)[0]!.uebungId);
  });
});

// Alle Sätze mit dem Ziel, der letzte jeder Übung mit `mehr` Wiederholungen darüber
function durchgespielt(z: AppZustand, einheit: Einheit, mehr: number): Einheit {
  let e = starte(einheit, jetzt);
  while (aktuellerSchritt(e) < schritte(e).length) {
    const s = schritte(e)[aktuellerSchritt(e)]!;
    const v = satzVorgabe(z, e, s);
    e = trageSatzEin(z, e, s, v.wert + (v.limit ? mehr : 0), jetzt, undefined, 'passend');
  }
  return e;
}

describe('Vorschlag für die Ausgewogenheit', () => {
  const ohneWahl = (t = jetzt, dauerMin = 40) => ({ jetzt: t, ortId: 'zuhause', dauerMin });

  it('beginnt mit den Muskeln, die das Haupttraining wenig abdeckt, und passt in die Zeit', () => {
    const z = voll();
    const wahl = ergaenzungVorschlag(z, ohneWahl());
    expect(wahl).toContain('Ruecken');
    expect(wahl).not.toContain('Bauch');
    expect(planeErgaenzung(z, eing(wahl)).knapp).toBe(false);
    expect(ergaenzungVorschlag(z, ohneWahl(jetzt, 15)).length).toBeGreaterThan(0);
  });

  it('8 Wochen mit 1 oder 2 Trainings: alle Muskelgruppen kommen dran, Rücken und Arme mit mehr Sätzen als Beine und Bauch', () => {
    for (const tage of [[2], [1, 4]]) {
      let z = voll();
      const anzahl = new Map<Muskel, number>();
      const saetze = new Map<Muskel, number>();
      for (let woche = 0; woche < 8; woche++) for (const tag of tage) {
        const t = zeitpunkt(woche * 7 + tag, 18);
        const wahl = ergaenzungVorschlag(z, ohneWahl(t));
        for (const m of wahl) anzahl.set(m, (anzahl.get(m) ?? 0) + 1);
        const { einheit } = planeErgaenzung(z, eing(wahl, 40, { jetzt: t }));
        const dosis = dosisProMuskel(z, einheit);
        for (const m of MUSKELN) saetze.set(m, (saetze.get(m) ?? 0) + dosis[m]);
        z = schliesseEinheitAb(z, { ...durchgespielt(z, einheit, 1), gestartetAm: t, beendetAm: t }, t);
      }
      for (const b of GEZIELT.bereiche) expect(anzahl.get(b.muskeln[0]!) ?? 0).toBeGreaterThanOrEqual(2);
      for (const m of ['Ruecken', 'Bizeps'] as const) for (const n of ['Quadrizeps', 'Bauch'] as const) {
        expect(saetze.get(m)!).toBeGreaterThan(saetze.get(n)!);
      }
    }
  });
});

describe('letzter Satz ans Limit', () => {
  it('nur der letzte Satz jeder Übung, mit Reserve 0 gespeichert', () => {
    const z = voll();
    const { einheit } = planeErgaenzung(z, eing(['Brust', 'Bizeps']));
    for (const s of schritte(einheit)) {
      const p = einheit.bloecke[s.block]!.positionen[s.position]!;
      expect(satzVorgabe(z, einheit, s).limit === true).toBe(s.satz === p.saetze && !satzVorgabe(z, einheit, s).kalibrierung);
      expect(satzVorgabe(z, { ...einheit, ergaenzung: undefined }, s).limit).toBeUndefined();
    }
    const fertig = durchgespielt(z, einheit, 3);
    expect(positionen(fertig).every((p) => p.reserve === 0)).toBe(true);
    expect(einheitSchema.parse(fertig).ergaenzung).toEqual(['Brust', 'Bizeps']);
  });

  const position = (feedback: Position['feedback'], letzter: number): Position => ({
    uebungId: 'kh_curls', saetze: 3, zielWdh: 10, last: 10, feedback, wunsch: true, reserve: 0,
    ergebnisse: [10, 10, letzter].map((wdh, i) => ({ nr: i + 1, wdh, last: 10, zeit: jetzt })),
  });
  const mitLast = () => { const z = voll(); return { ...z, varianten: z.varianten.map((v) => (v.uebungId === 'kh_curls' ? { ...v, last: 10, zielWdh: 10 } : v)) }; };

  it('„Steigern“ wirkt, wenn das Ziel im letzten Satz geschafft ist, „Passt“ hält das Ziel', () => {
    const z = mitLast();
    const passt = werteUebungAus(z, position('passend', 13), jetzt, 'zuhause').variante;
    expect([passt.last, passt.zielWdh]).toEqual([10, 10]);
    const steigern = werteUebungAus(z, position('leicht', 10), jetzt, 'zuhause').variante;
    expect(steigern.last! > 10 || steigern.zielWdh > 10).toBe(true);
  });

  it('die Kraftschätzung rechnet ohne Reserve und überschätzt dadurch nicht', () => {
    const z = mitLast();
    const p = position('passend', 13);
    const u = uebungVon(z, 'kh_curls')!;
    const e = z.einstellungen[0]!;
    expect(leistungswert(e, u, p)!).toBeCloseTo(10 * (1 + (13 + 2) / 30));
  });
});

describe('Modus', () => {
  it('ohne Pausenregel, auch nach 4 Wochen; im Trainingsplan gilt sie weiter', () => {
    const z = voll();
    const fertig = schliesseEinheitAb(z, durchgespielt(z, planeErgaenzung(z, eing(['Brust'])).einheit, 1), jetzt);
    const spaeter = zeitpunkt(30, 18);
    expect(trainingspause(fertig, spaeter)).toBeUndefined();
    expect(trainingspause({ ...fertig, einstellungen: [{ ...fertig.einstellungen[0]!, modus: 'plan' }] }, spaeter)?.tage).toBeGreaterThan(21);
  });

  it('Wochen mit gezielter Ergänzung ändern die persönliche Volumengrenze nicht', () => {
    const z = voll();
    const fertig = schliesseEinheitAb(z, durchgespielt(z, planeErgaenzung(z, eing(['Brust'])).einheit, 1), jetzt);
    const nachher = wochenabschluss(fertig, fertig.wochen[0]!.id);
    const mz = nachher.muskeln.find((m) => m.muskel === 'Brust')!;
    expect(mz.persoenlicheGrenze).toBe(persoenlicheGrenze(z, z.einstellungen[0]!, 'Brust'));
    expect(mz.gleichWochen).toBe(0);
  });

  it('10 Wochen gezielte Ergänzung lösen danach im Trainingsplan keine Erholungswoche aus', () => {
    const z = { ...voll({ modus: 'plan' }), wochen: [], einheiten: [] };
    const fertig = schliesseEinheitAb(z, durchgespielt(z, planeErgaenzung(z, eing(['Brust'])).einheit, 0), jetzt);
    const ids = Array.from({ length: 14 }, (_, i) => isoWoche(plusTage(jetzt, 7 * i)));
    const mit = (gezielt: boolean) => ({
      ...fertig, varianten: [], wochen: ids.map((id) => ({ ...fertig.wochen[0]!, id })),
      einheiten: ids.map((woche, i) => ({ ...fertig.einheiten[0]!, id: woche, woche, bloecke: [], beendetAm: plusTage(jetzt, 7 * i), ...(gezielt ? {} : { ergaenzung: undefined }) })),
    });
    const danach = plusTage(jetzt, 7 * 14);
    expect(erholungswocheAngebot(mit(false), danach)).toBe('zehnWochen');
    expect(erholungswocheAngebot(mit(true), danach)).toBeNull();
  });

  it('der Modus bleibt im Backup erhalten; ältere Daten ohne Modus bleiben gültig', () => {
    const e = voll().einstellungen[0]!;
    expect(einstellungenSchema.parse(e).modus).toBe('ergaenzung');
    const { modus: _, ...alt } = e;
    expect(einstellungenSchema.parse(alt).modus).toBeUndefined();
  });
});
