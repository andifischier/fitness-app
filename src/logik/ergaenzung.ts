// Modus „Gezielte Ergänzung“ (Entscheidungen 02.01.2027): Training für selbst gewählte Muskelgruppen neben
// einem anderen Haupttraining. Ohne Wochenziel, Erholung, Max-Test und Pausenregeln; die Muskeln gelten als
// fit. Rein und deterministisch wie das Planungsmodul.
import { stundenZwischen } from './datum';
import { EINHEIT, ERGAENZUNG, GEZIELT, MUSTER_ART, PROFIL } from '../konfiguration';
import {
  arbeitssaetze, aufwaermenFuer, bildeBloecke, dosisProMuskel, einstellungenVon, faellige, geschaetzteDauer, hauptmuskel, hauptvarianten, istGrund,
  leereEinheit, maxSaetzeVon, schwerereZuerst, setzeKgAbwechslung, setzeVorbelastung, type Auswahl, type Kandidat, type Kontext,
} from './planung';
import { MUSKELN, MUSTER_IDS, type AppZustand, type Einheit, type Muskel, type MusterId, type Uebung } from './typen';
import { einheitZeit, fertigeEinheiten, uebungVon } from './verlauf';

export interface ErgaenzungEingabe { jetzt: string; ortId: string; muskeln: readonly Muskel[]; dauerMin: number; klassisch?: boolean }

export interface ErgaenzungPlan {
  einheit: Einheit;
  knapp: boolean;                   // mindestens eine Muskelgruppe bekommt weniger als 6 Sätze, mit mehr Zeit mehr
  voll: boolean;                    // mehr Sätze sieht die App für diese Muskeln nicht vor
  empfohlenMin?: number;            // Dauer, mit der alle genug bekommen; fehlt sie, hilft nur eine kleinere Auswahl
  ohneUebung: Muskel[];             // erster Muskel jeder gewählten Gruppe, für die am Ort keine Übung geht
}

interface Bereich { muskeln: readonly Muskel[]; gewicht: number; kandidaten: Kandidat[]; gewaehlt: Auswahl[] }

const summe = (liste: readonly Auswahl[]) => liste.reduce((s, a) => s + a.saetze, 0);

// Gewählte Bereiche mit den Übungen, die für sie am Ort zur Wahl stehen.
function bereicheFuer(c: Kontext, muskeln: readonly Muskel[]): Bereich[] {
  const { z, e, ort, jetzt } = c;
  const proMuster = MUSTER_IDS.filter((m) => MUSTER_ART[m] !== 'kondition')
    .map((muster) => ({ muster, liste: hauptvarianten(z, muster, ort, jetzt, e) }));
  return GEZIELT.bereiche.filter((b) => b.muskeln.some((m) => muskeln.includes(m))).map((b) => {
    const drin = b.muskeln.filter((m) => muskeln.includes(m));
    const kandidaten: Kandidat[] = [];
    for (const { muster, liste } of proMuster) {
      for (const k of liste) {
        const ziel = k.istErsatz ? GEZIELT.ersatzFuer[muster] : hauptmuskel(k.uebung);
        if (ziel && drin.includes(ziel) && !kandidaten.some((x) => x.uebung.id === k.uebung.id)) kandidaten.push(k);
      }
    }
    return { muskeln: drin, gewicht: b.gewicht, kandidaten, gewaehlt: [] };
  });
}

// Nummer der letzten Einheit je Muster und Hauptmuskel, damit z. B. Rudern und Klimmzüge sich abwechseln.
function zuletztTrainiert(z: AppZustand): Map<string, number> {
  const zuletzt = new Map<string, number>();
  fertigeEinheiten(z).forEach((einheit, i) => {
    for (const p of einheit.bloecke.filter((b) => b.typ !== 'zirkel').flatMap((b) => b.positionen)) {
      const u = uebungVon(z, p.uebungId);
      if (u && !p.istMaxTest && p.ergebnisse.length > 0) zuletzt.set(schluessel(u), i);
    }
  });
  return zuletzt;
}
const schluessel = (u: Uebung) => `${u.muster}|${hauptmuskel(u)}`;

// Nächste Übung eines Bereichs: der Muskel mit den wenigsten Sätzen, dann eine noch nicht genutzte Bewegung,
// Grundübung vor Isolation, und was am längsten nicht dran war; innerhalb der Bewegung die fällige Variante.
function naechsteUebung(c: Kontext, b: Bereich, benutzt: Set<string>, zuletzt: Map<string, number>): Kandidat | undefined {
  const frei = b.kandidaten.filter((k) => !benutzt.has(k.uebung.id) && ergaenzt(b, k.uebung.muster));
  const gruppen = new Map<string, Kandidat[]>();
  for (const k of frei) gruppen.set(schluessel(k.uebung), [...(gruppen.get(schluessel(k.uebung)) ?? []), k]);
  const rang = (u: Uebung) => [
    summe(b.gewaehlt.filter((a) => hauptmuskel(a.k.uebung) === hauptmuskel(u))),
    b.gewaehlt.filter((a) => a.k.uebung.muster === u.muster).length,
    istGrund(u) ? 0 : 1,
    zuletzt.get(schluessel(u)) ?? -1,
  ];
  let beste: { k: Kandidat; r: number[] } | undefined;
  for (const liste of gruppen.values()) {
    const k = faellige(c.z, liste)!;
    const r = rang(k.uebung);
    const i = beste ? r.findIndex((x, j) => x !== beste!.r[j]) : 0;
    if (!beste || (i >= 0 && r[i]! < beste.r[i]!)) beste = { k, r };
  }
  return beste?.k;
}

// Flys erst nach einer Drückübung (Entscheidung 09.11.2026), außer am Ort gibt es keine.
function ergaenzt(b: Bereich, muster: MusterId): boolean {
  const basis = ERGAENZUNG[muster];
  return !basis || b.gewaehlt.some((a) => a.k.uebung.muster === basis) || !b.kandidaten.some((k) => k.uebung.muster === basis);
}

// Verteilt `budget` Sätze: zuerst bekommt jeder Bereich seine Mindestsätze (auch über das Budget hinaus), dann
// reihum der mit den wenigsten Sätzen je Gewicht, erst mehr Sätze der gewählten Übungen, dann eine weitere.
function verteile(c: Kontext, vorlage: readonly Bereich[], budget: number, zuletzt: Map<string, number>): Bereich[] {
  const bereiche = vorlage.map((b) => ({ ...b, gewaehlt: [] as Auswahl[] }));
  const benutzt = new Set<string>();
  const neue = (b: Bereich, saetze: number): boolean => {
    if (b.gewaehlt.length >= GEZIELT.maxUebungenJeGewicht * b.gewicht) return false;
    const k = naechsteUebung(c, b, benutzt, zuletzt);
    if (!k) return false;
    benutzt.add(k.uebung.id);
    b.gewaehlt.push({ k, saetze });
    return true;
  };
  for (const b of bereiche) neue(b, GEZIELT.minSaetzeJeBereich);
  const { min } = EINHEIT.saetzeProUebung;
  const mehr = (b: Bereich, platz: number): boolean => {
    const breite = b.gewaehlt.length < b.muskeln.length ? GEZIELT.saetzeBreite : Infinity;
    const aufstocken = (grenze: number) => {
      const a = b.gewaehlt.find((x) => x.saetze < Math.min(grenze, maxSaetzeVon(c.z, x.k.uebung)));
      if (a) a.saetze += 1;
      return a !== undefined;
    };
    return aufstocken(breite) || (platz >= min && neue(b, min)) || aufstocken(Infinity);
  };
  for (;;) {
    const platz = budget - bereiche.reduce((s, b) => s + summe(b.gewaehlt), 0);
    if (platz < 1) break;
    const reihe = bereiche.filter((b) => b.gewaehlt.length > 0)
      .sort((x, y) => summe(x.gewaehlt) / x.gewicht - summe(y.gewaehlt) / y.gewicht);
    if (!reihe.some((b) => mehr(b, platz))) break;
  }
  return bereiche;
}

function baue(c: Kontext, eing: ErgaenzungEingabe, bereiche: readonly Bereich[]): Einheit {
  const gewaehlt = bereiche.flatMap((b) => b.gewaehlt.map((a) => ({ ...a })));
  setzeKgAbwechslung(c, gewaehlt);
  const rang = { grund: 0, isolation: 1, zusatz: 2, kondition: 3 } as const;
  const liste = schwerereZuerst([...gewaehlt].sort((a, b) => rang[MUSTER_ART[a.k.uebung.muster]] - rang[MUSTER_ART[b.k.uebung.muster]]));
  const { bloecke, format } = bildeBloecke(c, liste, eing.klassisch === true);
  const einheit = setzeVorbelastung(c.z, {
    ...leereEinheit({ jetzt: eing.jetzt, ortId: eing.ortId, prognose: 1, morgenWieder: false, laenger: false }, format),
    ergaenzung: MUSKELN.filter((m) => eing.muskeln.includes(m)),
    aufwaermen: aufwaermenFuer(c.z, c.ort, bloecke, eing.jetzt), bloecke,
  });
  return { ...einheit, geschaetzteDauerMin: geschaetzteDauer(c.z, einheit) };
}

export function planeErgaenzung(z: AppZustand, eing: ErgaenzungEingabe): ErgaenzungPlan {
  const ort = z.orte.find((o) => o.id === eing.ortId);
  if (!ort) {
    const leer = leereEinheit({ jetzt: eing.jetzt, ortId: eing.ortId, prognose: 1, morgenWieder: false, laenger: false });
    return { einheit: { ...leer, ergaenzung: [...eing.muskeln] }, knapp: false, voll: false, ohneUebung: [] };
  }
  const c: Kontext = { z, e: einstellungenVon(z), ort, jetzt: eing.jetzt };
  const vorlage = bereicheFuer(c, eing.muskeln);
  const zuletzt = zuletztTrainiert(z);
  const mitDauer = (dauerMin: number) => {
    let budget = Math.ceil(arbeitssaetze(z, dauerMin, eing.klassisch === true) * GEZIELT.budgetReserve);
    for (;;) {
      const bereiche = verteile(c, vorlage, budget, zuletzt);
      const einheit = baue(c, eing, bereiche);
      const saetze = bereiche.reduce((s, b) => s + summe(b.gewaehlt), 0);
      if (einheit.geschaetzteDauerMin <= dauerMin || budget <= 0) return { bereiche, einheit };
      budget = Math.min(budget, saetze) - 1;
    }
  };
  const plan = mitDauer(eing.dauerMin);
  const saetzeVon = (bereiche: readonly Bereich[]) => bereiche.map((b) => summe(b.gewaehlt));
  // Genug sind 6 Sätze je Muskelgruppe (Beine 12) oder so viele, wie ihre Übungen hergeben.
  const moeglich = saetzeVon(verteile(c, vorlage, Number.MAX_SAFE_INTEGER, zuletzt));
  const genug = (bereiche: readonly Bereich[]) => saetzeVon(bereiche)
    .every((n, i) => n >= Math.min(moeglich[i]!, GEZIELT.genugSaetzeJeGewicht * vorlage[i]!.gewicht));
  const knapp = !genug(plan.bereiche);
  const { max, schritt } = PROFIL.wunschdauerMin;
  let empfohlenMin: number | undefined;
  for (let d = eing.dauerMin + schritt; knapp && empfohlenMin === undefined && d <= max; d += schritt) {
    if (genug(mitDauer(d).bereiche)) empfohlenMin = d;
  }
  return {
    einheit: plan.einheit, knapp, voll: saetzeVon(plan.bereiche).every((n, i) => n >= moeglich[i]!), ...(empfohlenMin !== undefined ? { empfohlenMin } : {}),
    ohneUebung: vorlage.filter((b) => b.kandidaten.length === 0).map((b) => b.muskeln[0]!),
  };
}

// Vorschlag für die Ausgewogenheit (Entscheidung 02.01.2027): die Muskelgruppen mit den wenigsten Sätzen der
// letzten 2 Wochen, Haupttraining geschätzt mitgezählt; so viele, wie in der Zeit genug Sätze bekommen.
export function ergaenzungVorschlag(z: AppZustand, eing: Omit<ErgaenzungEingabe, 'muskeln'>): Muskel[] {
  const ort = z.orte.find((o) => o.id === eing.ortId);
  if (!ort) return [];
  const saetze = new Map<Muskel, number>(MUSKELN.map((m) => [m, GEZIELT.haupttrainingSaetze[m] ?? 0]));
  for (const einheit of fertigeEinheiten(z)) {
    const stunden = stundenZwischen(einheitZeit(einheit), eing.jetzt);
    if (stunden < 0 || stunden > GEZIELT.ausgleichTage * 24) continue;
    const dosis = dosisProMuskel(z, einheit);
    for (const m of MUSKELN) saetze.set(m, saetze.get(m)! + dosis[m]);
  }
  const c: Kontext = { z, e: einstellungenVon(z), ort, jetzt: eing.jetzt };
  const schnitt = (b: Bereich) => b.muskeln.reduce((s, m) => s + saetze.get(m)!, 0) / b.muskeln.length;
  const reihe = bereicheFuer(c, MUSKELN).filter((b) => b.kandidaten.length > 0).sort((a, b) => schnitt(a) - schnitt(b));
  let wahl: Muskel[] = [];
  for (const b of reihe) {
    const mehr = [...wahl, ...b.muskeln];
    if (wahl.length > 0 && planeErgaenzung(z, { ...eing, muskeln: mehr }).knapp) break;
    wahl = mehr;
  }
  return MUSKELN.filter((m) => wahl.includes(m));
}
