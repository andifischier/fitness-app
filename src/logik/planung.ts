// Planungsmodul laut Spezifikation, Abschnitt „Planungslogik“. Rein und deterministisch: Die
// aktuelle Zeit wird übergeben; der Zustand wird nur gelesen, nie verändert.
import {
  ABLEITUNG, BEWERTUNG, NUR_ALS_FAVORIT, ROTATION, ERHOLUNGSWOCHE, EINHEIT, ERGAENZUNG, ERSATZ, FOKUS_GRUPPEN, KOERPERHAELFTE, LASTTYP_RANG, MAXTEST, MUSTER_ART, PROFIL,
  KOMBI, PROGRESSION, TESTTAG, TRAININGSPAUSE, WOCHENZIEL, WORKOUT, ZEITBUDGET, ZIRKEL,
} from '../konfiguration';
import { isoWoche, plusTage, stundenZwischen, verbleibendeTage, wochenNummer, wochentag } from './datum';
import {
  alleUebungen, bandStufen, hatAktiveSperre, hatUtensil, istGesperrt, lastraster, uebungErlaubt, uebungMoeglich,
} from './equipment';
import {
  BAND_STUFEN, MUSKELN, MUSTER_IDS, PRIORITAETEN, type AppZustand, type BandStufe, type Block, type EigenesWorkout, type Einheit,
  type Einstellungen, type Muskel, type MusterId, type MusterZustand, type Ort, type Position, type Uebung, type Woche, type Zirkel,
} from './typen';
import {
  BAND_NAMEN, einheitZeit, einstellungenVon, faelligerMaxTest, fertigeEinheiten, istErgaenzung, istErholt, kapazitaetswert, letzteEinheitZeit, seitRueckkehrTrainiert,
  gefallenVon, leichtereVariante, sitzungen, sterneVon, trainingspause, uebungVon, wdhBei, wdhStufe, zielReserve, type Pause,
} from './verlauf';
import { workoutAmOrt } from './workouts';

export { einstellungenVon, erholungsfenster, istErholt } from './verlauf';

type ProMuskel = Record<Muskel, number>;
type Fokus = Einheit['fokus'];
type Format = Einheit['format'];

export interface Kandidat { uebung: Uebung; istErsatz: boolean }
export interface Startwerte { zielWdh: number; last?: number; bandStufe?: BandStufe; langsam?: boolean }
export interface StartfragenErgebnis {
  prognoseAbfragen: boolean; prognoseVorschlag: number; ortId: string;
  morgenWiederVorschlag: boolean; laengerAnbieten: boolean; ruhetagEmpfohlen: boolean;
  zirkelVorschlag: boolean; finisherAnbieten: boolean;
}
export interface EinheitEingabe {
  jetzt: string; ortId: string; prognose: number; morgenWieder: boolean; laenger: boolean; zirkelId?: string;
  erholungswoche?: boolean;         // angenommene Erholungswoche, solange die Woche noch nicht gespeichert ist
  klassisch?: boolean;              // Klassisch statt Kombi (Standard: Kombi, Entscheidung 21.10.2026)
  // Vor dem Start gewählt (Entscheidung 31.10.2026): Muskeln für heute (ohne Angabe der Vorschlag)
  // und Wunschdauer in Minuten (ohne Angabe die Standarddauer). Reicht der Bedarf der Woche nicht für
  // die Wunschdauer, bekommen die geplanten Muskeln mehr Sätze (Entscheidung 09.11.2026: fokussiert, bis
  // 16 je Muskel); sie zählen für die Woche wie alle anderen.
  muskeln?: Muskel[];
  dauerMin?: number;
}
export interface MuskelVorschlag { gewaehlt: Muskel[]; nichtErholt: Muskel[] }

const leer = (): ProMuskel => Object.fromEntries(MUSKELN.map((m) => [m, 0])) as ProMuskel;
const begrenze = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

export const hauptmuskel = (u: Uebung): Muskel | undefined => u.primaer[0];
export const istGrund = (u: Uebung) => MUSTER_ART[u.muster] === 'grund';

export function gewicht(e: Einstellungen, m: Muskel): number {
  return WOCHENZIEL.prioritaet[e.prioritaeten[m]].gewicht;
}

// Beitrag einer Übung pro Satz zu jedem Muskel (fraktionelle Sätze). Ein eigener Anteil im Katalog
// (`anteile`, z. B. Hip Thrust für hintere Oberschenkel 0,25; Entscheidung 01.11.2026) ersetzt 0,5 und gilt
// im Zirkel im selben Verhältnis.
export function beitrag(u: Uebung, primaer: number = WOCHENZIEL.anteilPrimaer, sekundaer: number = WOCHENZIEL.anteilSekundaer) {
  return [
    ...u.primaer.map((m) => [m, primaer] as const),
    ...u.sekundaer.map((m) => [m, sekundaer * ((u.anteile?.[m] ?? WOCHENZIEL.anteilSekundaer) / WOCHENZIEL.anteilSekundaer)] as const),
  ];
}

// Zeitkosten eines Satzes in mittleren Sätzen: Einseitige Übungen brauchen die Arbeitszeit doppelt
// (Entscheidung 01.11.2026).
function satzKosten(u: Uebung, satzdauer: number): number {
  return u.einseitig ? 1 + ZEITBUDGET.einseitigZusatzSek / satzdauer : 1;
}

// ---------- Zeitbudget ----------

// Echte Satzdauer in Sekunden: gleitender Mittelwert der letzten Einheiten dieses Formats.
export function echteSatzdauer(z: AppZustand, format: Format): number | undefined {
  const anzahl = ZEITBUDGET.echteSatzdauerAbEinheit;
  const werte = fertigeEinheiten(z)
    .filter((e) => e.status === 'abgeschlossen' && e.format === format && e.gestartetAm && e.beendetAm)
    .slice(-anzahl)
    .map((e) => {
      const saetze = e.bloecke.reduce((s, b) => s + b.positionen.reduce((t, p) => t + p.ergebnisse.length, 0), 0);
      const sek = stundenZwischen(e.gestartetAm!, e.beendetAm!) * 3600 - ZEITBUDGET.aufwaermenMin * 60;
      return saetze > 0 && sek > 0 ? sek / saetze : undefined;
    })
    .filter((w): w is number => w !== undefined);
  return werte.length >= anzahl ? werte.reduce((a, b) => a + b, 0) / werte.length : undefined;
}

function satzdauerKlassisch(e: Einstellungen): number {
  return ZEITBUDGET.satzArbeitSek + ZEITBUDGET.anteilGrundpause * e.pausenSek.grund
    + ZEITBUDGET.anteilIsolationspause * e.pausenSek.isolation;
}

function satzdauerSupersatz(e: Einstellungen): number {
  return (2 * ZEITBUDGET.satzArbeitSek + e.pausenSek.supersatz) / 2;
}

// Arbeitssätze pro Einheit ohne Bauch und Waden. Das Wochenziel rechnet mit Kombi (Standard).
export function arbeitssaetze(z: AppZustand, minuten: number, klassisch = false): number {
  return Math.max(0, Math.floor(((minuten - ZEITBUDGET.aufwaermenMin) * 60) / mittlereSatzdauer(z, klassisch)));
}

function mittlereSatzdauer(z: AppZustand, klassisch: boolean): number {
  const e = einstellungenVon(z);
  return echteSatzdauer(z, klassisch ? 'klassisch' : 'supersatz') ?? (klassisch ? satzdauerKlassisch(e) : satzdauerSupersatz(e));
}

// ---------- Wochenziel ----------

export function persoenlicheGrenze(z: AppZustand, e: Einstellungen, m: Muskel): number {
  const gespeichert = z.muskeln.find((x) => x.muskel === m)?.persoenlicheGrenze;
  return gespeichert ?? WOCHENZIEL.prioritaet[e.prioritaeten[m]].grenzeStart + PROFIL.grenzeNachLevel[e.level];
}

export function istErholungswoche(z: AppZustand, jetzt: string, angenommen = false): boolean {
  if (istErgaenzung(z)) return false;   // keine Erholungswochen in der gezielten Ergänzung
  return z.wochen.find((w) => w.id === isoWoche(jetzt))?.erholungswoche ?? angenommen;
}

// Erholungswoche 50 %; nach einer Trainingspause 70 % (über 21 Tage zwei Wochen lang).
export function wochenzielFaktor(z: AppZustand, jetzt: string, erholungswoche = false): number {
  if (istErholungswoche(z, jetzt, erholungswoche)) return ERHOLUNGSWOCHE.volumenAnteil;
  const pause = trainingspause(z, jetzt);
  if (!pause) return 1;
  const wochen = pause.tage > TRAININGSPAUSE.leichtBisTage ? TRAININGSPAUSE.wochenNachLangerPause : 1;
  const ab = isoWoche(pause.rueckkehr);
  const bis = isoWoche(plusTage(pause.rueckkehr, 7 * (wochen - 1)));
  const woche = isoWoche(jetzt);
  if (woche < ab || woche > bis) return 1;
  // Ab der zweiten Woche nach langer Pause nur noch, solange die Leistung nicht zurück ist (Entscheidung 01.11.2026).
  return woche > ab && leistungNachPauseZurueck(z, pause, jetzt) ? 1 : TRAININGSPAUSE.wochenzielAnteil;
}

// Haben alle seit der Rückkehr trainierten Varianten mit Vergleich vor der Pause in ihrer ersten Einheit
// danach mindestens 95 % der Leistung von davor erreicht (und mindestens eine)?
export function leistungNachPauseZurueck(z: AppZustand, pause: Pause, jetzt: string): boolean {
  const e = einstellungenVon(z);
  const gesehen = new Set<string>();
  let verglichen = false;
  for (const einheit of fertigeEinheiten(z)) {
    const t = einheit.gestartetAm ?? einheit.erstelltAm;
    if (t < pause.rueckkehr || t >= jetzt || einheit.format === 'zirkel' || einheit.format === 'test') continue;
    for (const p of einheit.bloecke.flatMap((b) => b.positionen)) {
      const u = uebungVon(z, p.uebungId);
      if (!u || p.istMaxTest || p.ergebnisse.length === 0 || gesehen.has(u.id)) continue;
      gesehen.add(u.id);
      const vorher = sitzungen(z, u.id, pause.rueckkehr).filter((x) => x.einheit.format !== 'test').at(-1);
      const davor = vorher && kapazitaetswert(e, u, vorher.position);
      const nachher = kapazitaetswert(e, u, p);
      if (davor === undefined || nachher === undefined || davor <= 0) continue;
      if (nachher < TRAININGSPAUSE.leistungZurueckAb * davor) return false;
      verglichen = true;
    }
  }
  return verglichen;
}

export function wochenziele(z: AppZustand, prognose: number, ortId: string, jetzt: string, erholungswoche = false): ProMuskel {
  const e = einstellungenVon(z);
  const faktor = wochenzielFaktor(z, jetzt, erholungswoche);
  const budget = prognose * arbeitssaetze(z, e.standardDauerMin) * WOCHENZIEL.fraktionelleSaetzeProArbeitssatz;
  // Bauch und Waden laufen außerhalb des Zeitbudgets und verbrauchen keinen Anteil (Entscheidung 01.11.2026).
  const summe = MUSKELN.filter((m) => !WOCHENZIEL.ausserhalbBudget.includes(m)).reduce((s, m) => s + gewicht(e, m), 0);
  const ziele = leer();
  for (const m of MUSKELN) {
    const p = WOCHENZIEL.prioritaet[e.prioritaeten[m]];
    const deckel = einmalProWoche(e, m) ? WOCHENZIEL.einmalProWoche.maxSaetze : Infinity;
    ziele[m] = Math.round(faktor * Math.min(persoenlicheGrenze(z, e, m), p.obergrenze, deckel,
      Math.max(p.untergrenze, (budget * gewicht(e, m)) / summe)));
  }
  const ort = z.orte.find((o) => o.id === ortId);
  if (ort && hatAktiveSperre(e, jetzt)) {
    // Fällt durch eine Sperre jede Übung weg, in der ein Muskel primär ist, ist sein Ziel 0.
    const ohneSperren = { ...e, einschraenkungen: [] };
    const vorher = primaerAbgedeckt(z, ohneSperren, ort, jetzt);
    const nachher = primaerAbgedeckt(z, e, ort, jetzt);
    for (const m of vorher) if (!nachher.has(m)) ziele[m] = 0;
  }
  return ziele;
}

function primaerAbgedeckt(z: AppZustand, e: Einstellungen, ort: Ort, jetzt: string): Set<Muskel> {
  const muskeln = new Set<Muskel>();
  for (const muster of MUSTER_IDS) {
    if (MUSTER_ART[muster] === 'kondition') continue;
    for (const k of hauptvarianten(z, muster, ort, jetzt, e)) k.uebung.primaer.forEach((m) => muskeln.add(m));
  }
  return muskeln;
}

// ---------- Volumen ----------

// Fraktionelle Sätze pro Muskel; geplante Einheiten zählen die geplanten, sonst die erledigten Sätze.
export function dosisProMuskel(z: AppZustand, einheit: Einheit): ProMuskel {
  const dosis = leer();
  for (const block of einheit.bloecke) {
    for (const p of block.positionen) {
      const u = uebungVon(z, p.uebungId);
      if (!u) continue;
      if (block.typ === 'zirkel') {
        // Ein abgebrochener Zirkel zählt nur die erledigten Runden.
        const runden = einheit.status === 'abgebrochen' ? p.ergebnisse.length : block.runden ?? p.saetze;
        for (const [m, v] of beitrag(u, ZIRKEL.volumenPrimaer, ZIRKEL.volumenSekundaer)) dosis[m] += runden * v;
      } else {
        const saetze = einheit.status === 'geplant' ? p.saetze : p.ergebnisse.length;
        for (const [m, v] of beitrag(u)) dosis[m] += saetze * v;
      }
    }
  }
  return dosis;
}

// Was eine Einheit für das Wochenziel zählt (Entscheidung 10.11.2026, abnehmender Nutzen): je Muskel die ersten
// 6 fraktionellen Sätze voll, jeder weitere halb. Erholung und Satzzahlen der Einheit bleiben unberührt.
export function wochenDosis(dosis: ProMuskel): ProMuskel {
  const { vollBisSaetzeJeEinheit: voll, anteilDarueber: anteil } = WOCHENZIEL;
  const neu = leer();
  for (const m of MUSKELN) neu[m] = dosis[m] <= voll ? dosis[m] : voll + (dosis[m] - voll) * anteil;
  return neu;
}

// Tage dieser Woche, an denen der Muskel schon gearbeitet hat (beendete Einheiten, ohne Testtag).
// Einmal pro Woche (Entscheidung 10.11.2026): gilt für Waden auf „sehr niedrig“.
export function einmalProWoche(e: Einstellungen, m: Muskel): boolean {
  const r = WOCHENZIEL.einmalProWoche;
  return r.muskeln.includes(m) && e.prioritaeten[m] === r.prioritaet;
}

// Tage dieser Woche mit einer eigenen Übung für den Muskel (Hauptmuskel, mindestens ein Satz; Zirkel und
// Testtag zählen nicht).
function tageMitEigenerUebung(z: AppZustand, wocheId: string, m: Muskel): number {
  const tage = new Set(fertigeEinheiten(z).filter((x) => x.woche === wocheId && x.format !== 'test'
    && x.bloecke.some((b) => b.typ !== 'zirkel' && b.positionen.some((p) =>
      p.ergebnisse.length > 0 && uebungVon(z, p.uebungId)?.primaer.includes(m))))
    .map((x) => einheitZeit(x).slice(0, 10)));
  return tage.size;
}

function trainingstage(z: AppZustand, wocheId: string, m: Muskel): number {
  const tage = new Set(fertigeEinheiten(z).filter((x) => x.woche === wocheId && x.format !== 'test'
    && dosisProMuskel(z, x)[m] > 0).map((x) => einheitZeit(x).slice(0, 10)));
  return tage.size;
}

// ---------- Hauptvarianten ----------

export function musterstufe(z: AppZustand, e: Einstellungen, muster: MusterId): number {
  return z.muster.find((x) => x.muster === muster)?.stufe ?? PROFIL.musterstufeNachLevel[e.level];
}

// Rangfolge: Favorit; Varianten mit 1 Stern ans Ende; Vorrang laut Katalog (Last in der Dehnung bzw.
// seitliche Schulter, Entscheidung 01.11.2026); Abstand zur Musterstufe; mehr Sterne; Lasttyp; Katalogreihenfolge.
// Die ersten vier Schlüssel bestimmen, was als gleichauf gilt.
function rangiere(z: AppZustand, e: Einstellungen, muster: MusterId, liste: Uebung[]) {
  const stufe = musterstufe(z, e, muster);
  const reihenfolge = alleUebungen(z).map((u) => u.id);
  const schluessel = (u: Uebung) => [
    e.favoriten.includes(u.id) ? 0 : 1,
    sterneVon(e, u.id) === 1 ? 1 : 0,
    u.vorrang ? 0 : 1,
    u.lasttyp === 'Last' ? Math.max(0, u.stufe - stufe) : Math.abs(u.stufe - stufe),
    -sterneVon(e, u.id),
    LASTTYP_RANG[u.lasttyp],
    reihenfolge.indexOf(u.id),
  ];
  const vergleiche = (a: number[], b: number[]) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
    return 0;
  };
  return liste.map((u) => ({ u, k: schluessel(u) })).sort((a, b) => vergleiche(a.k, b.k));
}

const equipmentSchluessel = (u: Uebung) => JSON.stringify(u.equipment.map((g) => [...g].sort()).sort());

// Hauptvarianten A und B eines Musters am Ort; bei fehlendem Equipment der Ersatz (markiert).
export function hauptvarianten(z: AppZustand, muster: MusterId, ort: Ort, jetzt: string,
  e: Einstellungen = einstellungenVon(z)): Kandidat[] {
  const varianten = alleUebungen(z).filter((u) => u.muster === muster);
  const erlaubt = varianten.filter((u) => uebungErlaubt(e, ort, u, jetzt));
  if (erlaubt.length > 0) {
    const gespeichert = z.muster.find((x) => x.muster === muster)?.hauptvarianten ?? [];
    const gueltig = gespeichert.map((id) => erlaubt.find((u) => u.id === id));
    if (gueltig.length > 0 && gueltig.every((u) => u)) {
      const fest = ohneEinStern(z, e, gueltig as Uebung[], erlaubt);
      return (istRotation(muster, e) ? rotationsAuswahl(z, e, ort, jetzt, muster, fest, erlaubt) : fest).map((u) => ({ uebung: u, istErsatz: false }));
    }
    // Übungen „nur als Favorit“ kommen nie von selbst (Entscheidung 10.11.2026); hat das Muster sonst keine,
    // entfällt es am Ort (Entscheidung 23.11.2026, z. B. Beincurls ohne Türanker).
    const automatisch = erlaubt.filter((u) => vonSelbstWaehlbar(e, u));
    if (automatisch.length === 0) return [];
    if (istRotation(muster, e)) return rotationsAuswahl(z, e, ort, jetzt, muster, [], erlaubt).map((u) => ({ uebung: u, istErsatz: false }));
    const sortiert = rangiere(z, e, muster, automatisch);
    const a = sortiert[0]!;
    // B höchstens 1 Stufe über der Musterstufe (Entscheidung 30.10.2026); sonst nur A. Bei Varianten
    // mit Gewicht regelt die Last die Schwierigkeit, die Grenze gilt dort nicht (wie in der Rangfolge).
    const grenze = musterstufe(z, e, muster) + EINHEIT.bMaxUeberMusterstufe;
    const rest = sortiert.slice(1).filter((r) => r.u.lasttyp === 'Last' || r.u.stufe <= grenze);
    if (rest.length === 0) return [{ uebung: a.u, istErsatz: false }];
    // B: nächstbeste Variante, innerhalb derselben Stufe bevorzugt mit anderem Equipment.
    const gleichAuf = rest.filter((r) => [0, 1, 2, 3].every((i) => r.k[i] === rest[0]!.k[i]));
    // Ohne eigene Beincurls am Ort (Entscheidung 23.11.2026) ist B der Hüfte eine Übung für den anderen
    // Hauptmuskel (z. B. Rumänisches Kreuzheben zu Hip Thrusts), damit die hinteren Oberschenkel mitkommen.
    const andererMuskel = muster === 'Huefte' && hauptvarianten(z, 'Beinbeuger', ort, jetzt, e).length === 0
      ? rest.find((r) => hauptmuskel(r.u) !== hauptmuskel(a.u)) : undefined;
    const b = andererMuskel ?? gleichAuf.find((r) => equipmentSchluessel(r.u) !== equipmentSchluessel(a.u)) ?? rest[0]!;
    return [a.u, b.u].slice(0, EINHEIT.maxHauptvarianten).map((u) => ({ uebung: u, istErsatz: false }));
  }
  // Ersatz nur bei fehlendem Equipment, nicht bei Sperren oder Ausschlüssen.
  if (varianten.some((u) => uebungMoeglich(ort, u) || istGesperrt(e, u, jetzt))) return [];
  for (const regel of ERSATZ[muster] ?? []) {
    if ('uebung' in regel) {
      const u = uebungVon(z, regel.uebung);
      if (u && uebungErlaubt(e, ort, u, jetzt)) return [{ uebung: u, istErsatz: true }];
    } else {
      const k = hauptvarianten(z, regel.muster, ort, jetzt, e)[0];
      if (k) return [{ uebung: k.uebung, istErsatz: true }];
    }
  }
  return [];
}

// Wechselnde Auswahl für alle Muster außer Kondition (Entscheidung 03.12.2026). Beim Ziel „Kraft“ behalten die
// Grundbewegungen A und B, weil A dort zweimal vor B kommt und mit 4 bis 8 Wiederholungen läuft.
export const istRotation = (muster: MusterId, e: Einstellungen) => ROTATION.muster.includes(muster)
  && !(e.ziele.includes('kraft') && MUSTER_ART[muster] === 'grund');

// Name ohne Zusatz wie „Dumbbell“: Russian Twists und Dumbbell Russian Twists gelten als eine Übung.
const grundname = (u: Uebung) => u.name.split(' ').filter((w) => !ROTATION.namensZusatz.includes(w)).join(' ').toLowerCase();

// Wechselnde Auswahl (Entscheidung 23.11.2026): die gespeicherten Übungen, aufgefüllt nach der Rangfolge bis
// `ROTATION.anzahl`; ohne Gewicht höchstens 1 Stufe über der Musterstufe (wie Variante B), keine mit 1 Stern
// und keine zweite mit demselben Grundnamen. Höchstens die Hälfte mit Gewicht, solange es genug andere gibt
// (sonst wären es beim Bauch nur Hantelübungen; gilt nur für `ROTATION.haelfteOhneGewicht`).
// Ohne eigene Beincurls am Ort (Entscheidung 23.11.2026) bleibt bei der Hüfte ein Platz für eine Übung des
// anderen Hauptmuskels, damit die hinteren Oberschenkel mitkommen.
function rotationsAuswahl(z: AppZustand, e: Einstellungen, ort: Ort, jetzt: string, muster: MusterId, fest: Uebung[],
  erlaubt: Uebung[]): Uebung[] {
  const grenze = musterstufe(z, e, muster) + EINHEIT.bMaxUeberMusterstufe;
  const auswahl = [...fest];
  const rangfolge = rangiere(z, e, muster, erlaubt.filter((x) => vonSelbstWaehlbar(e, x))).map((r) => r.u);
  const zweiterMuskel = muster === 'Huefte' && hauptvarianten(z, 'Beinbeuger', ort, jetzt, e).length === 0
    && new Set(rangfolge.map(hauptmuskel)).size > 1;
  const nurEinMuskel = (u: Uebung) => auswahl.every((x) => hauptmuskel(x) === hauptmuskel(u));
  for (const haelfte of ROTATION.haelfteOhneGewicht.includes(muster) ? [true, false] : [false]) {
    for (const u of rangfolge) {
      if (auswahl.length >= ROTATION.anzahl) break;
      if (auswahl.some((x) => x.id === u.id || grundname(x) === grundname(u))) continue;
      if (auswahl.length > 0 && (sterneVon(e, u.id) === 1 || (u.lasttyp !== 'Last' && u.stufe > grenze))) continue;
      if (haelfte && u.lasttyp === 'Last' && auswahl.filter((x) => x.lasttyp === 'Last').length >= ROTATION.anzahl / 2) continue;
      if (zweiterMuskel && auswahl.length === ROTATION.anzahl - 1 && nurEinMuskel(u)) continue;
      auswahl.push(u);
    }
  }
  return auswahl;
}

// Übungen, die nur als Favorit von selbst kommen (Entscheidung 10.11.2026)
export function vonSelbstWaehlbar(e: Einstellungen, u: Uebung): boolean {
  return !NUR_ALS_FAVORIT.includes(u.id) || e.favoriten.includes(u.id);
}

// 1 Stern: Eine Hauptvariante wird durch die beste erlaubte Alternative desselben Musters mit
// höchstens 1 Stufe Abstand und mindestens 2 Sternen ersetzt; gibt es keine, bleibt sie.
export function ohneEinStern(z: AppZustand, e: Einstellungen, liste: Uebung[], erlaubt: Uebung[]): Uebung[] {
  const neu = [...liste];
  neu.forEach((u, i) => {
    if (sterneVon(e, u.id) !== 1) return;
    const kandidaten = erlaubt.filter((v) => v.muster === u.muster && !neu.some((x) => x.id === v.id) && vonSelbstWaehlbar(e, v)
      && Math.abs(v.stufe - u.stufe) <= BEWERTUNG.ersatzMaxStufen && sterneVon(e, v.id) >= BEWERTUNG.ersatzMinSterne);
    const ersatz = rangiere(z, e, u.muster, kandidaten)[0];
    if (ersatz) neu[i] = ersatz.u;
  });
  return neu;
}

// A und B wechseln sich ab: fällig ist die Variante, die zuletzt nicht dran war (Max-Tests und Zirkel
// zählen nicht). Ohne Verlauf die mit mehr Sternen, bei Gleichstand A, bei zwei Varianten ohne Gewicht die
// leichtere (Entscheidung 30.10.2026).
// Ziel „Kraft“ (Entscheidung 01.11.2026): Bei Grundbewegungen kommt A zweimal, bevor B einmal dran ist.
export function faellige(z: AppZustand, kandidaten: Kandidat[]): Kandidat | undefined {
  const e = einstellungenVon(z);
  if (kandidaten[0] && istRotation(kandidaten[0].uebung.muster, e) && !kandidaten[0].istErsatz) return amLaengstenNicht(z, e, kandidaten);
  const [a, b] = kandidaten;
  if (!a || !b) return a;
  const ids = new Set([a.uebung.id, b.uebung.id]);
  const zuletzt: string[] = [];
  const aVorB = e.ziele.includes('kraft') && istGrund(a.uebung) ? PROFIL.kraftAVorB : 1;
  for (const einheit of fertigeEinheiten(z).reverse()) {
    const p = einheit.bloecke.filter((bl) => bl.typ !== 'zirkel').flatMap((bl) => bl.positionen)
      .filter((x) => ids.has(x.uebungId) && !x.istMaxTest && x.ergebnisse.length > 0).at(-1);
    if (!p) continue;
    zuletzt.push(p.uebungId);
    if (p.uebungId === b.uebung.id) return a;
    if (zuletzt.length >= aVorB) return b;
  }
  if (zuletzt.length > 0) return a;
  const sterne = sterneVon(e, b.uebung.id) - sterneVon(e, a.uebung.id);
  if (sterne !== 0) return sterne > 0 ? b : a;
  const ohneGewicht = a.uebung.lasttyp !== 'Last' && b.uebung.lasttyp !== 'Last';
  return ohneGewicht && b.uebung.stufe < a.uebung.stufe ? b : a;
}

// Wechselnde Auswahl (Entscheidung 23.11.2026): die Übung, die am längsten nicht dran war (Max-Tests und
// Zirkel zählen nicht); noch nie trainierte zuerst (unter ihnen „Gern“ vor „Selten“), bei Gleichstand die
// Reihenfolge der Auswahl. Seit 03.12.2026 gewichtet: Die Zahl der Einheiten seit dem letzten Mal zählt bei „Gern“ doppelt und bei
// „Selten“ halb (`ROTATION.faelligkeit`), so kommen Lieblinge etwa doppelt so oft wie andere.
function amLaengstenNicht(z: AppZustand, e: Einstellungen, kandidaten: Kandidat[]): Kandidat | undefined {
  const zuletzt = new Map<string, number>();
  const einheiten = fertigeEinheiten(z);
  einheiten.forEach((einheit, i) => {
    for (const p of einheit.bloecke.filter((bl) => bl.typ !== 'zirkel').flatMap((bl) => bl.positionen)) {
      if (!p.istMaxTest && p.ergebnisse.length > 0) zuletzt.set(p.uebungId, i);
    }
  });
  const faellig = (k: Kandidat) => {
    const i = zuletzt.get(k.uebung.id);
    const faktor = ROTATION.faelligkeit[gefallenVon(e, k.uebung.id) ?? 'ohne'];
    return (i === undefined ? ROTATION.nieTrainiert : einheiten.length - i) * faktor;
  };
  let beste: Kandidat | undefined;
  for (const k of kandidaten) if (!beste || faellig(k) > faellig(beste)) beste = k;
  return beste;
}

// Noch nie trainiert (kein Trainingsdatum der Variante; Testtag, Gewichtstest und Zirkel setzen keins):
// beim ersten Mal höchstens `EINHEIT.maxSaetzeErstesMal` Sätze (Entscheidung 30.10.2026).
export function nieTrainiert(z: AppZustand, uebungId: string): boolean {
  return !z.varianten.some((v) => v.uebungId === uebungId && v.zuletzt !== undefined);
}

// Je Hauptmuskel die zuletzt dafür gewählte Übung (aus der letzten Einheit mit diesem Muskel).
function letzteUebungJeMuskel(z: AppZustand): Map<Muskel, Uebung> {
  const letzte = new Map<Muskel, Uebung>();
  for (const einheit of fertigeEinheiten(z)) {
    for (const block of einheit.bloecke) {
      if (block.typ === 'zirkel') continue;
      for (const p of block.positionen) {
        const u = uebungVon(z, p.uebungId);
        const h = u && hauptmuskel(u);
        if (h && !p.istMaxTest) letzte.set(h, u);
      }
    }
  }
  return letzte;
}

// ---------- Startwerte einer Variante ----------

// Bereich einer Übung. Ziel „Kraft“ (Entscheidung 01.11.2026): Die gespeicherte Hauptvariante A einer
// Grundbewegung mit Gewicht nutzt 4 bis 8 Wiederholungen; ohne Zustand gilt der Katalogbereich.
export function bereichFuer(e: Einstellungen, u: Uebung, z?: AppZustand): { von: number; bis: number } {
  if (e.ziele.includes('kraft') && istGrund(u) && u.lasttyp === 'Last'
    && z?.muster.find((x) => x.muster === u.muster)?.hauptvarianten[0] === u.id) return PROFIL.kraftBereich;
  return u.bereich;
}

// Vorgeschlagenes Startgewicht einer neuen Last-Übung aus den Gewichtstests (Entscheidung 21.10.2026):
// Kraftschätzung der getesteten Übung des Basis-Musters, umgerechnet über die Faktoren in `ABLEITUNG`;
// davon die schwerste Last am Ort, die die Untergrenze mit Reserve 3 zulässt. Ohne Test: undefined.
const FAKTOREN: Record<string, { basis: MusterId; faktor: number }> = ABLEITUNG.faktoren;
const LASTTESTS: Partial<Record<MusterId, readonly string[]>> = TESTTAG.lasttests;

// Kraftschätzung des Basis-Musters einer Übung, umgerechnet auf die getestete Übung mit Faktor 1.
function basisKraft(z: AppZustand, u: Uebung): number | undefined {
  const ziel = FAKTOREN[u.id];
  if (!ziel) return undefined;
  return (LASTTESTS[ziel.basis] ?? []).flatMap((id) => {
    const v = z.varianten.find((x) => x.uebungId === id);
    const f = FAKTOREN[id];
    return v?.e1rm && f ? [v.e1rm / f.faktor] : [];
  })[0];
}

export function lastVorschlag(z: AppZustand, e: Einstellungen, ort: Ort, u: Uebung): number | undefined {
  const ziel = FAKTOREN[u.id];
  const raster = lastraster(ort, u);
  const basis = basisKraft(z, u);
  if (!ziel || raster.length === 0 || basis === undefined) return undefined;
  const schaetzung = basis * ziel.faktor * ABLEITUNG.sicherheit;
  const U = bereichFuer(e, u, z).von;
  return [...raster].reverse().find((kg) => wdhBei(schaetzung, kg, PROGRESSION.neueVarianteReserve) >= U) ?? raster[0];
}

export function startwerte(z: AppZustand, e: Einstellungen, ort: Ort, u: Uebung): Startwerte {
  const bereich = bereichFuer(e, u, z);
  const v = z.varianten.find((x) => x.uebungId === u.id);
  // Erstes Ziel einer Übung: die Untergrenze, mit Wiederholungen auf die gerade Zahl darunter (Entscheidung
  // 10.11.2026, z. B. 4 Klimmzüge bei Bereich 5 bis 12); Halteübungen bleiben bei der Untergrenze.
  const erstesZiel = u.bereich.einheit === 'Sek.' ? bereich.von : wdhStufe(bereich.von);
  const werte: Startwerte = { zielWdh: v?.zielWdh ?? erstesZiel };

  if (u.lasttyp === 'Last') {
    const raster = lastraster(ort, u);
    if (raster.length > 0) {
      if (v?.last === undefined) werte.last = lastVorschlag(z, e, ort, u) ?? raster[0];
      else if (raster.includes(v.last)) werte.last = v.last;
      else {
        // Fehlt die Last am Ort: nächstniedrigere, Ziel per Kraftschätzung umgerechnet.
        const last = [...raster].reverse().find((kg) => kg < v.last!) ?? raster[0]!;
        werte.last = last;
        if (v.e1rm) werte.zielWdh = wdhStufe(begrenze(wdhBei(v.e1rm, last, zielReserve(e)), bereich.von - 1, bereich.bis));
      }
    }
  }
  if (u.lasttyp === 'Band') {
    // Einfachste Stufe zuerst; bei unterstützenden Übungen ist das schwerere Band einfacher.
    const reihe = u.unterstuetzend ? [...BAND_STUFEN].reverse() : [...BAND_STUFEN];
    const vorhanden = reihe.filter((s) => bandStufen(ort, u).includes(s));
    if (!v?.bandStufe) werte.bandStufe = vorhanden[0];
    else if (vorhanden.includes(v.bandStufe)) werte.bandStufe = v.bandStufe;
    else {
      // Fehlt die Stufe am Ort: nächst einfachere vorhandene, sonst die einfachste.
      const pos = reihe.indexOf(v.bandStufe);
      werte.bandStufe = [...vorhanden].reverse().find((s) => reihe.indexOf(s) < pos) ?? vorhanden[0];
    }
  }
  if (v?.langsam) werte.langsam = true;
  return werte;
}

// Erste Einheit je Muster nach einer Pause: Ziel 2 Wdh. (Halteübungen 10 Sek.) weniger; nach über
// 21 Tagen zusätzlich 10 % weniger Last, ein leichteres Band bzw. eine Variantenstufe leichter.
function nachPause(z: AppZustand, e: Einstellungen, ort: Ort, u: Uebung, pause: Pause, jetzt: string): { uebung: Uebung; werte: Startwerte } {
  let uebung = u;
  if (pause.tage > TRAININGSPAUSE.leichtBisTage && (u.lasttyp === 'KG' || u.lasttyp === 'Zeit')) {
    const leichter = alleUebungen(z)
      .filter((v) => v.muster === u.muster && v.stufe < u.stufe && uebungErlaubt(e, ort, v, jetzt))
      .sort((a, b) => b.stufe - a.stufe || Number(b.lasttyp === u.lasttyp) - Number(a.lasttyp === u.lasttyp))[0];
    if (leichter) uebung = leichter;
  }
  const werte = startwerte(z, e, ort, uebung);
  if (z.varianten.some((v) => v.uebungId === uebung.id)) {
    const weniger = uebung.lasttyp === 'Zeit' ? TRAININGSPAUSE.zeitWeniger : TRAININGSPAUSE.zielWeniger;
    werte.zielWdh = Math.max(1, werte.zielWdh - weniger);
  }
  if (pause.tage > TRAININGSPAUSE.leichtBisTage) {
    if (werte.last !== undefined) {
      const ziel = werte.last * (1 - TRAININGSPAUSE.lastAbschlag);
      const raster = lastraster(ort, uebung);
      werte.last = [...raster].reverse().find((kg) => kg <= ziel + 1e-9) ?? raster[0] ?? werte.last;
    }
    if (werte.bandStufe) {
      const reihe = uebung.unterstuetzend ? [...BAND_STUFEN].reverse() : [...BAND_STUFEN];
      const vorhanden = reihe.filter((s) => bandStufen(ort, uebung).includes(s));
      const pos = vorhanden.indexOf(werte.bandStufe);
      if (pos > 0) werte.bandStufe = vorhanden[pos - 1];
    }
  }
  return { uebung, werte };
}

// ---------- Erzeugung einer Einheit ----------

export interface Auswahl { k: Kandidat; saetze: number; abwechslungFuer?: string }
interface Plan { einheit: Einheit; budgetSaetze: number; freieSaetze: number; bedarfOffen: boolean }

// Für die Planung erledigtes Volumen der Woche. Seit 09.11.2026 (Entscheidung) zählen auch die Sätze einer
// längeren Wunschdauer; das frühere Feld `Woche.obendrauf` (Entscheidung 31.10.2026) bleibt ohne Wirkung.
export function erledigtFuerPlanung(woche: Woche | undefined): ProMuskel {
  return { ...(woche?.erledigt ?? leer()) };
}

interface Grundlage {
  prognose: number; erholungswoche: boolean; ziele: ProMuskel; erledigt: ProMuskel; n: number;
  erholt: Record<Muskel, boolean>; fokus: Fokus;
}

// Schritte 2 bis 4: Prognose, Restzahl n mit Pacing-Korrektur, Erholung und Fokus.
function grundlage(z: AppZustand, e: Einstellungen, ort: Ort, eing: EinheitEingabe): Grundlage {
  const jetzt = eing.jetzt;
  const woche = z.wochen.find((w) => w.id === isoWoche(jetzt));
  const erledigteEinheiten = woche?.einheiten ?? 0;
  const prognose = Math.max(eing.prognose, erledigteEinheiten + 1);
  const erledigt = erledigtFuerPlanung(woche);
  const erholungswoche = istErholungswoche(z, jetzt, eing.erholungswoche);
  const ziele = wochenziele(z, prognose, ort.id, jetzt, erholungswoche);
  const tage = verbleibendeTage(jetzt);
  const letzte = letzteEinheitZeit(z);
  let n = Math.max(1, Math.min(prognose - erledigteEinheiten, tage));
  if (letzte && stundenZwischen(letzte, jetzt) >= WOCHENZIEL.pacingAbStunden) {
    n = Math.max(1, Math.min(n, Math.ceil(tage / 2)));
  }
  const erholt = Object.fromEntries(MUSKELN.map((m) => [m, istErholt(z.muskeln.find((x) => x.muskel === m), jetzt)])) as Record<Muskel, boolean>;
  const fokus: Fokus = eing.morgenWieder ? waehleFokus(z, e, erholt, ziele, erledigt) : 'ganz';
  return { prognose, erholungswoche, ziele, erledigt, n, erholt, fokus };
}

const imFokusVon = (fokus: Fokus) => (m: Muskel) => fokus === 'ganz' || m === 'Bauch' || FOKUS_GRUPPEN[fokus].includes(m);

// Vorschlag der Muskeln für „Vor dem Start“ (Entscheidung 31.10.2026): die erholten Muskeln des Fokus
// (Ganzkörper: alle erholten). Nicht erholte Muskeln sind wählbar, aber markiert.
export function muskelVorschlag(z: AppZustand, eing: EinheitEingabe): MuskelVorschlag {
  const e = einstellungenVon(z);
  const ort = z.orte.find((o) => o.id === eing.ortId);
  if (!ort) return { gewaehlt: [], nichtErholt: [] };
  const g = grundlage(z, e, ort, eing);
  const imFokus = imFokusVon(g.fokus);
  return {
    gewaehlt: MUSKELN.filter((m) => imFokus(m) && g.erholt[m]),
    nichtErholt: MUSKELN.filter((m) => !g.erholt[m]),
  };
}

function waehleFokus(z: AppZustand, e: Einstellungen, erholt: Record<Muskel, boolean>, ziele: ProMuskel, erledigt: ProMuskel): Fokus {
  const zuletzt = (g: readonly Muskel[]) =>
    g.map((m) => z.muskeln.find((x) => x.muskel === m)?.letzteBelastung ?? '').reduce((a, b) => (a > b ? a : b), '');
  const defizit = (g: readonly Muskel[]) =>
    g.filter((m) => erholt[m]).reduce((s, m) => s + Math.max(0, ziele[m] - erledigt[m]) * gewicht(e, m), 0);
  const { oben, unten } = FOKUS_GRUPPEN;
  let fokus: 'oben' | 'unten';
  if (zuletzt(oben) !== zuletzt(unten)) fokus = zuletzt(oben) < zuletzt(unten) ? 'oben' : 'unten';
  else fokus = defizit(oben) >= defizit(unten) ? 'oben' : 'unten';
  if (!FOKUS_GRUPPEN[fokus].some((m) => erholt[m])) fokus = fokus === 'oben' ? 'unten' : 'oben';
  return fokus;
}

export function leereEinheit(eing: EinheitEingabe, format: Format = 'klassisch'): Einheit {
  return {
    id: `einheit-${eing.jetzt}`, woche: isoWoche(eing.jetzt), erstelltAm: eing.jetzt, status: 'geplant',
    ortId: eing.ortId, fokus: 'ganz', format, geschaetzteDauerMin: 0, aufwaermen: [], bloecke: [],
  };
}

export interface Kontext { z: AppZustand; e: Einstellungen; ort: Ort; jetzt: string; pause?: Pause; erholungswoche?: boolean }

// Abwechslung mit Körpergewicht (Entscheidung 09.11.2026): Ist die Hantelübung (Grundübung mit Gewicht) seit der
// letzten Abwechslung für sie (bzw. seit Beginn) mindestens 2-mal trainiert worden, kommt beim 3. Mal statt ihrer
// eine Körpergewichtsvariante desselben Musters. Abgestuft (Entscheidung 10.11.2026): zuerst ein direkter Ersatz mit
// demselben Hauptmuskel (z. B. einbeiniges Kreuzheben statt Rumänischem Kreuzheben), ohne einen solchen jede des
// Musters. Welche: die für diesen Hauptmuskel gespeicherte (`MusterZustand.kgVarianten`, sie folgt der Progression),
// sonst die schwerste am Ort mögliche bis zur Musterstufe, ohne eine passende die leichteste; Varianten mit 1 Stern
// zuletzt. Ohne Körpergewichtsvariante am Ort bleibt die Hantelübung.
export function kgAbwechslung(z: AppZustand, e: Einstellungen, ort: Ort, u: Uebung, jetzt: string): Uebung | undefined {
  if (u.lasttyp !== 'Last' || !istGrund(u)) return undefined;
  const letzte = fertigeEinheiten(z).filter((x) => einheitZeit(x) < jetzt && x.bloecke.some((b) =>
    b.positionen.some((p) => p.abwechslungFuer === u.id && p.ergebnisse.length > 0))).map(einheitZeit).at(-1) ?? '';
  const seither = sitzungen(z, u.id, jetzt).filter((x) => x.einheit.format !== 'test' && x.zeit > letzte).length;
  if (seither < EINHEIT.kgAbwechslungJedesMal - 1) return undefined;
  return kgVariante(z, e, ort, u.muster, hauptmuskel(u)!, jetzt);
}

// Höchstens 4 Sätze je Übung, beim ersten Mal 3 (Entscheidungen 30.10. und 03.12.2026).
export function maxSaetzeVon(z: AppZustand, u: Uebung): number {
  const { max } = EINHEIT.saetzeProUebung;
  return nieTrainiert(z, u.id) ? Math.min(max, EINHEIT.maxSaetzeErstesMal) : max;
}

// Ersetzt fällige Hantelübungen der Auswahl durch ihre Körpergewichtsvariante, höchstens einmal je Muster.
export function setzeKgAbwechslung(c: Kontext, auswahl: Auswahl[], erlaubt: (u: Uebung) => boolean = () => true): void {
  const ersetzt = new Set<MusterId>();
  for (const a of auswahl) {
    const u = a.k.uebung;
    if (ersetzt.has(u.muster) || a.k.istErsatz || !erlaubt(u)) continue;
    const kg = kgAbwechslung(c.z, c.e, c.ort, u, c.jetzt);
    if (!kg || auswahl.some((x) => x.k.uebung.id === kg.id)) continue;
    ersetzt.add(u.muster);
    a.abwechslungFuer = u.id;
    a.k = { uebung: kg, istErsatz: false };
    a.saetze = Math.min(a.saetze, Math.max(EINHEIT.saetzeProUebung.min, maxSaetzeVon(c.z, kg)));
  }
}

// Gespeicherte Körpergewichtsvariante für die Hantelübungen mit diesem Hauptmuskel; ältere Daten hatten eine
// je Muster (`kgVariante`).
export function gespeicherteKgVariante(mz: MusterZustand | undefined, h: Muskel): string | undefined {
  return mz?.kgVarianten?.[h] ?? mz?.kgVariante;
}

export function kgVariante(z: AppZustand, e: Einstellungen, ort: Ort, muster: MusterId, h: Muskel, jetzt: string): Uebung | undefined {
  const moeglich = alleUebungen(z).filter((v) => v.muster === muster && v.lasttyp === 'KG' && uebungErlaubt(e, ort, v, jetzt));
  const direkt = moeglich.filter((v) => hauptmuskel(v) === h);
  const erlaubt = direkt.length > 0 ? direkt : moeglich;
  const gespeichert = gespeicherteKgVariante(z.muster.find((x) => x.muster === muster), h);
  const bekannt = erlaubt.find((v) => v.id === gespeichert);
  if (bekannt) return bekannt;
  const stufe = musterstufe(z, e, muster);
  const einStern = (v: Uebung) => Number(sterneVon(e, v.id) === 1);
  const passend = erlaubt.filter((v) => v.stufe <= stufe)
    .sort((a, b) => einStern(a) - einStern(b) || b.stufe - a.stufe)[0];
  return passend ?? [...erlaubt].sort((a, b) => einStern(a) - einStern(b) || a.stufe - b.stufe)[0];
}

function neuePosition(c: Kontext, k: Kandidat, saetze: number): Position {
  const { z, e, ort, jetzt, pause } = c;
  const nachDerPause = pause !== undefined && !seitRueckkehrTrainiert(z, k.uebung.muster, pause.rueckkehr, jetzt);
  const angepasst = nachDerPause
    ? nachPause(z, e, ort, k.uebung, pause, jetzt)
    : { uebung: k.uebung, werte: startwerte(z, e, ort, k.uebung) };
  // Erholungswoche (Entscheidung 01.11.2026): 1 Wdh. (Halteübungen 5 Sek.) mehr Reserve, also ein
  // niedrigeres Ziel; Ziel und Last der Variante bleiben gespeichert, wie sie sind.
  const werte = { ...angepasst.werte };
  if (c.erholungswoche && z.varianten.some((v) => v.uebungId === angepasst.uebung.id)) {
    const inSek = angepasst.uebung.bereich.einheit === 'Sek.';
    // Mit 2er-Schritten (Entscheidung 09.11.2026) wird das Ziel auf die nächste gerade Zahl darunter gerundet.
    const weniger = werte.zielWdh - ERHOLUNGSWOCHE.reservePlus * (inSek ? PROGRESSION.sekProWdh : 1);
    werte.zielWdh = inSek ? Math.max(1, weniger) : wdhStufe(weniger);
  }
  return {
    uebungId: angepasst.uebung.id, saetze, ...werte,
    ...(k.istErsatz ? { istErsatz: true } : {}), ergebnisse: [],
  };
}

function kgText(kg: number): string {
  return `${String(kg).replace('.', ',')} kg`;
}

// Mobility-Zeilen der Muster ohne Doppelte; Zeilen „(nur mit BAND)“ nur, wenn das Utensil am Ort ist.
export function mobilityZeilen(z: AppZustand, ort: Ort, muster: Iterable<MusterId>): string[] {
  const mobility: string[] = [];
  for (const m of muster) {
    for (const zeile of z.katalog.aufwaermen.mobility[m] ?? []) {
      const nurMit = /\s*\(nur mit ([A-Z]+)\)$/.exec(zeile);
      if (nurMit && !hatUtensil(ort, nurMit[1]!)) continue;
      const text = zeile.replace(/\s*\(nur mit [A-Z]+\)$/, '');
      if (!mobility.includes(text)) mobility.push(text);
    }
  }
  return mobility;
}

// Gibt es für eine Last-Übung schon eine Last? Sonst wählt der Nutzer sie im ersten Satz (Kalibrierung).
export function lastBekannt(z: AppZustand, u: Uebung): boolean {
  return u.lasttyp !== 'Last' || z.varianten.some((v) => v.uebungId === u.id && v.last !== undefined);
}

// Wie die Last einer Übung angezeigt wird: bekannt, als Vorschlag aus den Gewichtstests (erster Satz
// bleibt ein Kalibrierungssatz) oder „Gewicht wählst du im 1. Satz“.
export function lastAnzeige(z: AppZustand, u: Uebung): 'bekannt' | 'vorschlag' | 'waehlen' {
  if (lastBekannt(z, u)) return 'bekannt';
  return basisKraft(z, u) !== undefined ? 'vorschlag' : 'waehlen';
}

// Muster der Positionen, die mit den meisten Sätzen zuerst (bei Gleichstand in der Reihenfolge der Einheit).
export function musterNachSaetzen(z: AppZustand, positionen: Position[]): MusterId[] {
  const saetze = new Map<MusterId, number>();
  for (const p of positionen) {
    const u = uebungVon(z, p.uebungId);
    if (u) saetze.set(u.muster, (saetze.get(u.muster) ?? 0) + Math.max(1, p.saetze));
  }
  return [...saetze.keys()].sort((a, b) => saetze.get(b)! - saetze.get(a)!);
}

// Allgemeiner Teil (Entscheidung 29.10.2026): immer der Anfang; arbeiten Ober- und Unterkörper (oder
// keiner von beiden), je die erste Zeile jeder Hälfte; arbeitet nur eine Hälfte, alle Zeilen dieser Hälfte.
function allgemeinFuer(z: AppZustand, muster: MusterId[]): string[] {
  const a = z.katalog.aufwaermen.allgemein;
  const haelften = new Set(muster.map((m) => KOERPERHAELFTE[m]).filter((h) => h !== undefined));
  if (haelften.size === 1) return [...a.immer, ...a[[...haelften][0]!]];
  return [...a.immer, ...a.oben.slice(0, 1), ...a.unten.slice(0, 1)];
}

export function aufwaermenFuer(z: AppZustand, ort: Ort, bloecke: Block[], jetzt: string): Einheit['aufwaermen'] {
  const a = z.katalog.aufwaermen;
  const muster = musterNachSaetzen(z, bloecke.flatMap((b) => b.positionen));
  const zeilen = allgemeinFuer(z, muster).map((t) => ({ uebungId: '', vorgabe: t }));
  const mobility = mobilityZeilen(z, ort, muster);
  zeilen.push(...mobility.slice(0, a.maxMobilityZeilen).map((t) => ({ uebungId: '', vorgabe: t })));
  const erste = bloecke.flatMap((b) => b.positionen).find((p) => {
    const u = uebungVon(z, p.uebungId);
    return u && istGrund(u) && !p.istMaxTest;
  });
  if (erste) zeilen.push(aufwaermsatz(z, ort, erste, jetzt));
  return zeilen;
}

// Aufwärmsatz der ersten Grundübung. Mit Gewicht: etwa 50 % der Last, ohne bekannte Last (Kalibrierung
// folgt) „leichtes Gewicht“ (Entscheidung 21.10.2026). Ohne Gewicht nennt er seit 14.11.2026
// (Entscheidung) etwas Konkretes statt „leichtere Variante“: bei Band-Übungen das nächstleichtere Band,
// sonst die nächstleichtere Übung am Ort (bei gleicher Stufe derselbe Lasttyp) mit ihrem leichtesten Band; gibt es nichts Leichteres, dieselbe
// Übung mit etwa halb so vielen Wiederholungen wie ihr Ziel.
function aufwaermsatz(z: AppZustand, ort: Ort, erste: Position, jetzt: string): Einheit['aufwaermen'][number] {
  const a = z.katalog.aufwaermen;
  const u = uebungVon(z, erste.uebungId)!;
  const zeile = (x: Uebung, text?: string, wdh = a.aufwaermsatz.wdh) =>
    ({ uebungId: x.id, vorgabe: `${wdh} Wdh. ${x.name}${text ? `: ${text}` : ''}` });
  if (erste.last !== undefined) {
    if (lastAnzeige(z, u) === 'waehlen') return zeile(u, 'leichtes Gewicht');
    const raster = lastraster(ort, u);
    const ziel = erste.last * a.aufwaermsatz.anteilLast;
    return zeile(u, kgText([...raster].reverse().find((x) => x <= ziel) ?? raster[0] ?? ziel));
  }
  const leichteresBand = (x: Uebung, ab?: BandStufe) => {
    const reihe = x.unterstuetzend ? [...BAND_STUFEN] : [...BAND_STUFEN].reverse();
    const vorhanden = reihe.filter((b) => bandStufen(ort, x).includes(b));
    return ab === undefined ? vorhanden.at(-1) : vorhanden.find((b) => reihe.indexOf(b) > reihe.indexOf(ab));
  };
  const bandText = (b: BandStufe) => `Band ${BAND_NAMEN[b]}`;
  if (u.lasttyp === 'Band' && erste.bandStufe) {
    const band = leichteresBand(u, erste.bandStufe);
    if (band) return zeile(u, bandText(band));
  }
  // Ohne Vorrang für Nebenvarianten: so nah wie möglich an der Übung, bei gleicher Stufe derselbe Lasttyp.
  const leichter = leichtereVariante(z, ort, u, jetzt, []);
  if (leichter) {
    const band = leichter.lasttyp === 'Band' ? leichteresBand(leichter) : undefined;
    return zeile(leichter, band ? bandText(band) : leichter.lasttyp === 'Last' ? 'leichtes Gewicht' : undefined);
  }
  return zeile(u, erste.bandStufe ? bandText(erste.bandStufe) : undefined,
    Math.max(1, Math.round(erste.zielWdh * a.aufwaermsatz.anteilLast)));
}

function plane(z: AppZustand, eing: EinheitEingabe, budgetVorgabe?: number): Plan {
  const e = einstellungenVon(z);
  const ort = z.orte.find((o) => o.id === eing.ortId);
  if (!ort) return { einheit: leereEinheit(eing), budgetSaetze: 0, freieSaetze: 0, bedarfOffen: false };
  if (eing.zirkelId) {
    const zirkel = z.katalog.zirkel.find((x) => x.id === eing.zirkelId);
    if (zirkel) return { einheit: zirkelEinheit(z, e, ort, zirkel, eing), budgetSaetze: 0, freieSaetze: 0, bedarfOffen: false };
  }

  // Schritte 2 bis 4: Woche, Prognose (steigt automatisch), Restzahl n, Erholung und Fokus
  const jetzt = eing.jetzt;
  const g = grundlage(z, e, ort, eing);
  const { prognose, erholungswoche, ziele, erledigt, n, fokus } = g;
  // Gewählte Muskeln (Entscheidung 31.10.2026): Nur sie bekommen Bedarf; nicht erholte, aber gewählte
  // gelten heute als erholt. Muskeln, die der Nutzer aus dem Vorschlag abgewählt hat (z. B. Muskelkater),
  // gelten als nicht erholt; Muskeln außerhalb des Vorschlags bleiben wie ohne Auswahl.
  const vorschlag = MUSKELN.filter((m) => imFokusVon(fokus)(m) && g.erholt[m]);
  const wahl = eing.muskeln ? new Set(eing.muskeln) : new Set(vorschlag);
  const erholt = Object.fromEntries(MUSKELN.map((m) => [m,
    wahl.has(m) || (g.erholt[m] && !vorschlag.includes(m))])) as Record<Muskel, boolean>;

  // Schritt 5: Bedarf
  const bedarf = leer();
  for (const m of MUSKELN) {
    const rest = Math.max(0, ziele[m] - erledigt[m]);
    if (einmalProWoche(e, m)) {
      // Der ganze Rest in einem Training; hatte der Muskel diese Woche schon seine Übung, nichts mehr.
      bedarf[m] = wahl.has(m) && tageMitEigenerUebung(z, isoWoche(jetzt), m) === 0 ? Math.ceil(rest - 1e-9) : 0;
      continue;
    }
    const anteil = fokus === 'ganz' ? rest / n : rest / Math.max(1, Math.ceil(n / 2));
    bedarf[m] = wahl.has(m) ? Math.min(EINHEIT.maxSaetzeProMuskel, Math.ceil(anteil)) : 0;
    // Erhaltung (Entscheidung 10.11.2026): Ziel schon erreicht, aber erst an einem Tag trainiert, z. B. nach einem
    // langen Training mit 12 Sätzen Brust: 2 bis 3 Sätze, solange die Woche unter der Obergrenze bleibt.
    const { min: emin, max: emax } = WOCHENZIEL.erhaltungSaetze;
    if (!wahl.has(m) || erholungswoche || ziele[m] <= 0 || bedarf[m] >= emin) continue;
    const tage = trainingstage(z, isoWoche(jetzt), m);
    if (tage < 1 || tage > WOCHENZIEL.erhaltungBisTrainingstage) continue;
    const platz = Math.floor(WOCHENZIEL.prioritaet[e.prioritaeten[m]].obergrenze - erledigt[m] + 1e-9);
    if (platz >= emin) bedarf[m] = Math.min(emax, platz);
  }

  // Schritt 6: Übungen gierig wählen aus den Hauptvarianten A und B aller Muster außer Rumpf und Waden
  const budget = budgetVorgabe ?? arbeitssaetze(z, e.standardDauerMin + (eing.laenger ? ZEITBUDGET.laengerMin : 0), eing.klassisch === true);
  const kosten = (u: Uebung) => satzKosten(u, mittlereSatzdauer(z, eing.klassisch === true));
  // A und B wechseln sich je Muster strikt ab (Entscheidung 30.10.2026): Die nicht fällige Variante kommt
  // nur, wenn die fällige schon gewählt ist (zweite Übung derselben Bewegung). Haben A und B verschiedene
  // Hauptmuskeln (z. B. Rumänisches Kreuzheben und Hip Thrust), bleiben beide frei, sonst fehlte einem
  // Muskel jede zweite Einheit seine Übung.
  const kandidaten: Kandidat[] = [];
  const zuerst = new Map<string, string>();   // nicht fällige Variante → fällige Variante desselben Musters
  for (const muster of MUSTER_IDS) {
    const art = MUSTER_ART[muster];
    if (art !== 'grund' && art !== 'isolation') continue;
    const haupt = hauptvarianten(z, muster, ort, jetzt, e);
    const faellig = faellige(z, haupt);
    for (const k of haupt) {
      if (kandidaten.some((x) => x.uebung.id === k.uebung.id)) continue;
      kandidaten.push(k);
      if (faellig && k !== faellig && hauptmuskel(k.uebung) === hauptmuskel(faellig.uebung)) zuerst.set(k.uebung.id, faellig.uebung.id);
    }
  }
  const dosis = leer();
  let gesamt = 0;

  // Max-Test (falls fällig) am Anfang; er zählt als ein harter Satz.
  const imFokus = (m: Muskel) => wahl.has(m);
  const test = faelligerMaxTest(z, jetzt, ort, prognose, erholungswoche, imFokus);
  const testUebung = test ? uebungVon(z, test.uebungId) : undefined;
  if (testUebung) {
    for (const [m, v] of beitrag(testUebung)) dosis[m] += v;
    gesamt += 1;
  }

  const wert = (u: Uebung) =>
    beitrag(u).reduce((s, [m, v]) => s + Math.min(Math.max(0, bedarf[m] - dosis[m]), v) * gewicht(e, m), 0);
  const letzteJeMuskel = letzteUebungJeMuskel(z);
  const gewaehlt: Auswahl[] = [];
  const benutzt = new Set<string>();
  // Abschlag für die Übung der letzten Einheit; zusätzlich für ihr Muster, wenn der Hauptmuskel ein
  // anderes Muster hat (z. B. Klimmzug nach Rudern; Entscheidung 21.10.2026).
  const abschlag = (u: Uebung): number => {
    const h = hauptmuskel(u)!;
    const zuletzt = letzteJeMuskel.get(h);
    if (!zuletzt) return 0;
    const andereMuster = kandidaten.some((k) => hauptmuskel(k.uebung) === h && k.uebung.muster !== u.muster
      && !ERGAENZUNG[k.uebung.muster]);
    // Bei wechselnder Auswahl zählt eine andere Übung desselben Musters wie dieselbe Übung (Entscheidung
    // 03.12.2026): Glute Bridge nach Hip Thrust ist kein neuer Reiz und soll Beincurls nicht verdrängen.
    const gleich = zuletzt.id === u.id || (zuletzt.muster === u.muster && istRotation(u.muster, e));
    return (gleich ? EINHEIT.abschlagLetzteEinheit : 0)
      + (zuletzt.muster === u.muster && andereMuster ? EINHEIT.abschlagGleichesMuster : 0);
  };
  // Eine weitere Übung für einen schon bedienten Hauptmuskel nur, wenn dafür noch mindestens die
  // kleinste Satzzahl offen ist; sonst bleibt der Platz für andere Muskeln (höchstens 6 Übungen).
  // Ersatzübungen (z. B. Chin-up für Bizeps) zählen für das ersetzte Muster und sind davon ausgenommen.
  // Übungen, deren Hauptmuskeln nicht erholt sind, entfallen ganz.
  // Bekam ein Hauptmuskel eine neue Übung mit höchstens 3 Sätzen, bleibt sein Rest in dieser Einheit
  // offen statt einer zweiten Übung (sonst verdrängen zweite Übungen ganze Muskelgruppen).
  const bedient = new Set<Muskel>();
  const gedeckelt = new Set<Muskel>();
  const lohnt = (k: Kandidat) => {
    const h = hauptmuskel(k.uebung)!;
    if (k.istErsatz || !bedient.has(h)) return true;
    return !gedeckelt.has(h) && bedarf[h] - dosis[h] >= EINHEIT.saetzeProUebung.min;
  };
  const dran = (k: Kandidat) => !zuerst.has(k.uebung.id) || benutzt.has(zuerst.get(k.uebung.id)!);
  // Ergänzungsmuster (Entscheidung 09.11.2026): Flys erst, wenn schon eine Drückübung gewählt ist.
  const ergaenzt = (k: Kandidat) => {
    const basis = ERGAENZUNG[k.uebung.muster];
    return !basis || gewaehlt.some((a) => a.k.uebung.muster === basis)
      || !kandidaten.some((x) => x.uebung.muster === basis && !x.istErsatz);
  };
  // Mehr Zeit (Entscheidung 09.11.2026): dann nur Übungen für Muskeln, die schon eine Übung haben.
  let nurMuskeln: Set<Muskel> | undefined;
  const uebungenFuer = (h: Muskel) => gewaehlt.filter((a) => hauptmuskel(a.k.uebung) === h).length;
  const moeglich = (k: Kandidat) => !benutzt.has(k.uebung.id) && dran(k) && ergaenzt(k) && k.uebung.primaer.every((m) => erholt[m])
    && (!nurMuskeln || nurMuskeln.has(hauptmuskel(k.uebung)!))
    && uebungenFuer(hauptmuskel(k.uebung)!) < EINHEIT.mehrZeit.maxUebungenJeMuskel
    && lohnt(k) && wert(k.uebung) > EINHEIT.minOffenerBedarf;
  // Eine zweite Übung desselben Musters nur, wenn für ihren Hauptmuskel keine Übung eines anderen
  // Musters offen ist (Entscheidung 30.10.2026: z. B. Rudern statt einer zweiten Klimmzug-Variante).
  const vielfalt = (k: Kandidat) => {
    if (k.istErsatz || !gewaehlt.some((a) => a.k.uebung.muster === k.uebung.muster)) return true;
    const h = hauptmuskel(k.uebung);
    return !kandidaten.some((x) => x.uebung.muster !== k.uebung.muster && hauptmuskel(x.uebung) === h
      && !gewaehlt.some((a) => a.k.uebung.muster === x.uebung.muster) && moeglich(x));
  };
  const offen = () => kandidaten.filter((k) => moeglich(k) && vielfalt(k));
  const { min, max: maxUeblich } = EINHEIT.saetzeProUebung;
  const maxSaetze = (u: Uebung) => maxSaetzeVon(z, u);
  const fuelle = (maxUebungen: number) => { while (gesamt < budget && gewaehlt.length < maxUebungen) {
    const liste = offen();
    if (liste.length === 0) break;
    const punkte = (u: Uebung) => wert(u)
      + (istGrund(u) ? EINHEIT.zuschlagGrunduebung : 0)
      + (e.favoriten.includes(u.id) ? EINHEIT.zuschlagFavorit : 0)
      + BEWERTUNG.zuschlag[sterneVon(e, u.id)]
      - abschlag(u);
    // Bei Gleichstand gewinnt die höhere Variantenstufe; zwischen A und B desselben Musters ohne
    // Gewicht die leichtere (Entscheidung 30.10.2026; mit Gewicht regelt die Last die Schwierigkeit).
    // Danach die Reihenfolge der Kandidaten.
    const ohneGewicht = (u: Uebung) => u.lasttyp !== 'Last';
    const vorrang = (k: Kandidat, b: Kandidat) => (k.uebung.muster === b.uebung.muster
      && ohneGewicht(k.uebung) && ohneGewicht(b.uebung)
      ? k.uebung.stufe < b.uebung.stufe : k.uebung.stufe > b.uebung.stufe);
    let beste = liste[0]!;
    for (const k of liste) {
      const d = punkte(k.uebung) - punkte(beste.uebung);
      if (d > 1e-9 || (Math.abs(d) <= 1e-9 && vorrang(k, beste))) beste = k;
    }
    benutzt.add(beste.uebung.id);
    const h = hauptmuskel(beste.uebung)!;
    const max = maxSaetze(beste.uebung);
    if (max < Math.min(maxUeblich, Math.ceil(bedarf[h] - dosis[h]))) gedeckelt.add(h);
    const saetze = Math.min(Math.max(min, Math.min(max, Math.ceil(bedarf[h] - dosis[h]))),
      Math.floor((budget - gesamt) / kosten(beste.uebung) + 1e-9));
    if (saetze <= 0) break;
    gewaehlt.push({ k: beste, saetze });
    bedient.add(h);
    gesamt += saetze * kosten(beste.uebung);
    for (const [m, v] of beitrag(beste.uebung)) dosis[m] += saetze * v;
  } };
  const { uebungen: maxWenig, bisPrognose: wenigBis } = EINHEIT.maxUebungenWenigEinheiten;
  fuelle(prognose <= wenigBis ? maxWenig : EINHEIT.maxUebungen);
  // Zeitbudget voll: kein ganzer Satz passt mehr (einseitige Sätze kosten mehr als einer).
  const bedarfOffen = budget - gesamt < 1 - 1e-9 && offen().length > 0;

  // Mehr Zeit, fokussiert (Entscheidung 09.11.2026, ersetzt „Sätze obendrauf“ vom 31.10.2026): Bleibt bei
  // einer Wunschdauer Zeit übrig, bekommen nur die Muskeln mehr, die schon eine Übung haben, bis 16 Sätze je
  // Muskel und Einheit, auch über das Wochenziel: zuerst reihum mehr Sätze der gewählten Übungen (neue
  // bleiben bei 3), dann weitere Übungen für diese Muskeln (höchstens 3 je Muskel). Die Sätze zählen für die
  // Woche wie alle anderen; spätere Einheiten planen entsprechend weniger für diese Muskeln.
  const vorMehrZeit = { ...dosis };
  const basisBedarf = { ...bedarf };
  if (eing.dauerMin !== undefined && gesamt < budget) {
    nurMuskeln = new Set(gewaehlt.map((a) => hauptmuskel(a.k.uebung)!).filter((m) => erholt[m]));
    for (const m of nurMuskeln) bedarf[m] = Math.max(bedarf[m], EINHEIT.mehrZeit.maxSaetzeProMuskel);
    const aufstocken = () => {
      let weiter = true;
      while (weiter && gesamt < budget) {
        weiter = false;
        for (const a of gewaehlt) {
          const h = hauptmuskel(a.k.uebung)!;
          if (gesamt + kosten(a.k.uebung) > budget + 1e-9 || a.saetze >= maxSaetze(a.k.uebung) || bedarf[h] - dosis[h] < 1) continue;
          a.saetze += 1;
          gesamt += kosten(a.k.uebung);
          for (const [m, v] of beitrag(a.k.uebung)) dosis[m] += v;
          weiter = true;
        }
      }
    };
    aufstocken();
    gedeckelt.clear();
    fuelle(EINHEIT.mehrZeit.maxUebungen);
    aufstocken();
  }
  // Was die längere Wunschdauer dazugebracht hat; Bauch, Waden und Arme rechnen ohne sie.
  const extra = leer();
  for (const m of MUSKELN) extra[m] = dosis[m] - vorMehrZeit[m];

  // Schritt 7: Bauch und Waden zusätzlich zum Zeitbudget
  const zusatz: Auswahl[] = [];
  for (const muster of MUSTER_IDS.filter((m) => MUSTER_ART[m] === 'zusatz')) {
    const k = faellige(z, hauptvarianten(z, muster, ort, jetzt, e));
    const m = k && hauptmuskel(k.uebung);
    if (!k || !m || !erholt[m]) continue;
    const saetze = Math.min(EINHEIT.maxSaetzeBauchWaden, Math.ceil(basisBedarf[m] - (dosis[m] - extra[m])));
    if (saetze <= 0) continue;
    zusatz.push({ k, saetze });
    for (const [mm, v] of beitrag(k.uebung)) dosis[mm] += saetze * v;
  }

  // Arme bei 1 bis 2 Einheiten (Entscheidung 01.11.2026): Ist für Bizeps oder Trizeps noch Bedarf offen und
  // hat er keine eigene Übung, kommt eine mit 2 bis 3 Sätzen zusätzlich zum Zeitbudget dazu (wie Bauch und Waden).
  // Seit 10.11.2026 ebenso für die hinteren Oberschenkel (Muster Beinbeuger, z. B. Sliding Leg Curls).
  if (prognose <= EINHEIT.armeZusatzBisPrognose) {
    for (const muster of EINHEIT.armeZusatzMuster) {
      const k = faellige(z, hauptvarianten(z, muster, ort, jetzt, e));
      const m = k && hauptmuskel(k.uebung);
      if (!k || !m || !erholt[m] || gewaehlt.some((a) => hauptmuskel(a.k.uebung) === m)) continue;
      const offen = basisBedarf[m] - (dosis[m] - extra[m]);
      if (offen < 1) continue;
      const { min: amin, max: amax } = EINHEIT.armeZusatzSaetze;
      const saetze = Math.min(maxSaetze(k.uebung), Math.max(amin, Math.min(amax, Math.ceil(offen))));
      zusatz.push({ k, saetze });
      for (const [mm, v] of beitrag(k.uebung)) dosis[mm] += saetze * v;
    }
  }

  // Das getestete Muster bekommt 50 % weniger weitere Sätze.
  if (testUebung) {
    for (const a of [...gewaehlt, ...zusatz]) {
      if (a.k.uebung.muster !== testUebung.muster) continue;
      // Höchstens bis auf 2 Sätze (Entscheidung 30.10.2026: keine Übung mit nur 1 Satz)
      const weniger = Math.min(a.saetze, Math.max(MAXTEST.minSaetzeNachTest, Math.round(a.saetze * MAXTEST.weitereSaetzeAnteil)));
      if (gewaehlt.includes(a)) gesamt -= (a.saetze - weniger) * kosten(a.k.uebung);
      a.saetze = weniger;
    }
  }

  // Abwechslung mit Körpergewicht (Entscheidung 09.11.2026): jedes 3. Mal statt der Hantelübung, höchstens
  // einmal je Muster und Einheit. Nicht in der Erholungswoche, nicht beim getesteten Muster und nicht in der
  // ersten Einheit des Musters nach einer Pause.
  const pause = trainingspause(z, jetzt);
  if (!erholungswoche) {
    setzeKgAbwechslung({ z, e, ort, jetzt }, gewaehlt, (u) => testUebung?.muster !== u.muster
      && (!pause || seitRueckkehrTrainiert(z, u.muster, pause.rueckkehr, jetzt)));
  }

  // Schritt 8: Reihenfolge und Supersatz-Paare
  const liste = schwerereZuerst([
    ...gewaehlt.filter((a) => istGrund(a.k.uebung)),
    ...gewaehlt.filter((a) => !istGrund(a.k.uebung)),
    ...zusatz,
  ]);
  const c: Kontext = { z, e, ort, jetzt, pause, erholungswoche };
  const gebildet = bildeBloecke(c, liste, eing.klassisch === true);
  const format = gebildet.format;
  const bloecke: Block[] = testUebung
    ? [{
      typ: 'einzeln', pauseSek: e.pausenSek.grund,
      positionen: [{ uebungId: testUebung.id, saetze: 1, zielWdh: 0, istMaxTest: true, ergebnisse: [] }],
    }, ...gebildet.bloecke]
    : gebildet.bloecke;
  const einheit: Einheit = setzeVorbelastung(z, {
    ...leereEinheit(eing, format),
    fokus,
    aufwaermen: aufwaermenFuer(z, ort, bloecke, jetzt),
    bloecke,
  });
  einheit.geschaetzteDauerMin = geschaetzteDauer(z, einheit);
  return { einheit, budgetSaetze: gesamt, freieSaetze: budget - gesamt, bedarfOffen };
}

// Zwei Varianten desselben Musters in einer Einheit: die schwerere (höhere Stufe) zuerst, solange man
// frisch ist (Entscheidung 02.11.2026). Die Übungen tauschen nur ihre Plätze; bei gleicher Stufe bleibt
// die Reihenfolge.
export function schwerereZuerst(liste: Auswahl[]): Auswahl[] {
  const neu = [...liste];
  for (const muster of new Set(liste.map((a) => a.k.uebung.muster))) {
    const plaetze = liste.flatMap((a, i) => (a.k.uebung.muster === muster ? [i] : []));
    if (plaetze.length < 2) continue;
    const sortiert = plaetze.map((i) => liste[i]!).sort((a, b) => b.k.uebung.stufe - a.k.uebung.stufe);
    plaetze.forEach((i, j) => { neu[i] = sortiert[j]!; });
  }
  return neu;
}

// Vorbelastung (Entscheidung 02.11.2026): Hat der Hauptmuskel einer Übung in einem früheren Block der
// Einheit schon als Primärmuskel gearbeitet (auch im Max-Test), liegt ihr Ziel um
// `EINHEIT.vorbelastungWeniger` Wdh. (Halteübungen × `PROGRESSION.sekProWdh` Sek.) tiefer, mindestens 1.
// Übungen einer Kombi-Runde belasten sich nicht gegenseitig vor. Neu bestimmt nach jeder Änderung der
// Einheit; Übungen mit erledigten Sätzen bleiben, wie sie sind. Zirkel und Testtag nicht.
export function setzeVorbelastung(z: AppZustand, einheit: Einheit): Einheit {
  if (einheit.format === 'zirkel' || einheit.format === 'test') return einheit;
  const gearbeitet = new Set<Muskel>();
  const bloecke = einheit.bloecke.map((b) => {
    if (b.typ === 'zirkel') return b;
    const positionen = b.positionen.map((p) => {
      const u = uebungVon(z, p.uebungId);
      if (!u || p.istMaxTest || p.ergebnisse.length > 0) return p;
      const h = hauptmuskel(u);
      const weniger = h && gearbeitet.has(h)
        ? EINHEIT.vorbelastungWeniger * (u.bereich.einheit === 'Sek.' ? PROGRESSION.sekProWdh : 1) : 0;
      const basis = p.zielWdh + (p.vorbelastet ?? 0);
      const neu: Position = { ...p, zielWdh: Math.max(1, basis - weniger) };
      if (neu.zielWdh < basis) neu.vorbelastet = basis - neu.zielWdh;
      else delete neu.vorbelastet;
      return neu;
    });
    for (const p of b.positionen) for (const m of uebungVon(z, p.uebungId)?.primaer ?? []) gearbeitet.add(m);
    return { ...b, positionen };
  });
  return { ...einheit, bloecke };
}

// Schritt 8: Kombi (Standard) bildet Runden aus bis zu `KOMBI.maxUebungen` Übungen, die sich nicht
// überschneiden: Ein Muskel, der in einer Übung Hauptmuskel ist, darf in keiner anderen Übung der Runde
// vorkommen (Entscheidung 21.10.2026). Die Rundengröße richtet sich nach den übrigen Übungen, damit
// möglichst keine allein bleibt; bevorzugt kommen Übungen mit gleicher Satzzahl zusammen.
// Klassisch: jede Übung einzeln.
export function bildeBloecke(c: Kontext, liste: Auswahl[], klassisch: boolean): { bloecke: Block[]; format: Format } {
  const { e } = c;
  const position = (x: Auswahl): Position =>
    ({ ...neuePosition(c, x.k, x.saetze), ...(x.abwechslungFuer ? { abwechslungFuer: x.abwechslungFuer } : {}) });
  const einzeln = (a: Auswahl): Block =>
    ({ typ: 'einzeln', positionen: [position(a)], pauseSek: istGrund(a.k.uebung) ? e.pausenSek.grund : e.pausenSek.isolation });
  if (klassisch) return { bloecke: liste.map(einzeln), format: 'klassisch' };

  const frei = [...liste];
  const bloecke: Block[] = [];
  let gruppiert = 0;
  while (frei.length > 0) {
    const max = KOMBI.maxUebungen;
    const groesse = frei.length <= max ? frei.length : frei.length === max + 1 ? Math.ceil(frei.length / 2) : max;
    const runde = [frei.shift()!];
    while (runde.length < groesse) {
      // Eine spätere Variante eines Musters rückt nicht vor die frühere (schwerere zuerst, Entscheidung 02.11.2026).
      // Eine Isolationsübung rückt nicht vor eine Grundübung, die ihren Hauptmuskel mitbenutzt
      // (z. B. Curls nicht vor Klimmzüge; Entscheidung 08.11.2026).
      const passend = frei.filter((x) => runde.every((r) => vertragenSich(r.k.uebung, x.k.uebung))
        && frei.find((y) => y.k.uebung.muster === x.k.uebung.muster) === x
        && !vorgezogeneIsolation(x.k.uebung, frei));
      if (passend.length === 0) break;
      const ziel = runde[0]!.saetze;
      const naechste = passend.reduce((b, x) => (Math.abs(x.saetze - ziel) < Math.abs(b.saetze - ziel) ? x : b));
      runde.push(naechste);
      frei.splice(frei.indexOf(naechste), 1);
    }
    if (runde.length === 1) bloecke.push(einzeln(runde[0]!));
    else {
      gruppiert += runde.length;
      bloecke.push({ typ: 'supersatz', positionen: runde.map(position), pauseSek: e.pausenSek.supersatz });
    }
  }
  const format: Format = gruppiert === 0 ? 'klassisch' : gruppiert === liste.length ? 'supersatz' : 'mix';
  return { bloecke, format };
}

// Isolationsübung, deren Hauptmuskel in einer noch offenen Grundübung arbeitet (Entscheidung 08.11.2026).
function vorgezogeneIsolation(u: Uebung, frei: Auswahl[]): boolean {
  if (MUSTER_ART[u.muster] !== 'isolation') return false;
  return frei.some((y) => istGrund(y.k.uebung) && u.primaer.some((m) => [...y.k.uebung.primaer, ...y.k.uebung.sekundaer].includes(m)));
}

// Zwei Übungen passen in eine Kombi-Runde, wenn kein Hauptmuskel der einen in der anderen arbeitet.
function vertragenSich(a: Uebung, b: Uebung): boolean {
  const alle = (u: Uebung) => [...u.primaer, ...u.sekundaer];
  return !a.primaer.some((m) => alle(b).includes(m)) && !b.primaer.some((m) => alle(a).includes(m));
}

export function geschaetzteDauer(z: AppZustand, einheit: Einheit): number {
  const saetze = einheit.bloecke.reduce((s, b) => s + b.positionen.reduce((t, p) => t + p.saetze, 0), 0);
  // Einseitige Übungen: je Satz die Arbeitszeit zusätzlich (Entscheidung 01.11.2026)
  const einseitig = einheit.bloecke.reduce((s, b) => s + b.positionen
    .reduce((t, p) => t + (uebungVon(z, p.uebungId)?.einseitig ? p.saetze : 0), 0), 0);
  const echte = echteSatzdauer(z, einheit.format);
  let sek = einseitig * ZEITBUDGET.einseitigZusatzSek;
  if (echte !== undefined) sek += saetze * echte;
  else {
    for (const b of einheit.bloecke) {
      const s = b.positionen.map((p) => p.saetze);
      const runden = b.typ === 'supersatz' ? Math.max(...s) : s.reduce((a, x) => a + x, 0);
      sek += s.reduce((a, x) => a + x, 0) * ZEITBUDGET.satzArbeitSek + runden * b.pauseSek;
    }
  }
  return saetze === 0 ? 0 : Math.round(ZEITBUDGET.aufwaermenMin + sek / 60);
}

// ---------- Zirkel ----------

export function zirkelStation(z: AppZustand, e: Einstellungen, ort: Ort, muster: MusterId, jetzt: string, hinweis = ''): Uebung | undefined {
  const varianten = alleUebungen(z).filter((u) => u.muster === muster && uebungErlaubt(e, ort, u, jetzt));
  const bevorzugt = bevorzugteStation(varianten, hinweis);
  if (bevorzugt) return bevorzugt;
  const ziel = musterstufe(z, e, muster) - ZIRKEL.stationStufenUnterMuster;
  const geeignet = varianten.filter((u) => u.zirkelGeeignet);
  const exakt = varianten.filter((u) => u.stufe === ziel);
  const niedriger = geeignet.filter((u) => u.stufe < ziel);
  const hoechste = (l: Uebung[]) => l.reduce<Uebung | undefined>((b, u) => (!b || u.stufe > b.stufe ? u : b), undefined);
  const niedrigste = (l: Uebung[]) => l.reduce<Uebung | undefined>((b, u) => (!b || u.stufe < b.stufe ? u : b), undefined);
  return exakt.find((u) => u.zirkelGeeignet) ?? exakt[0] ?? hoechste(niedriger) ?? niedrigste(geeignet) ?? niedrigste(varianten);
}

// Bevorzugte Übung aus dem Hinweis der Station (z. B. „Burpees bevorzugt“, „Thruster, ohne
// Kurzhanteln Sprung-Kniebeuge“): die am Ort mögliche Variante, deren Name bzw. ein Namensteil ab
// 5 Buchstaben im Hinweis am weitesten vorne steht (Entscheidung 21.10.2026).
function bevorzugteStation(varianten: Uebung[], hinweis: string): Uebung | undefined {
  const text = hinweis.toLowerCase();
  if (text === '') return undefined;
  const stelle = (u: Uebung) => {
    const teile = [u.name, ...u.name.split(/[^\p{L}]+/u).filter((t) => t.length >= ZIRKEL.hinweisMinBuchstaben)];
    const fund = teile.map((t) => text.indexOf(t.toLowerCase())).filter((i) => i >= 0);
    return fund.length > 0 ? Math.min(...fund) : Infinity;
  };
  let beste: Uebung | undefined;
  for (const u of varianten) if (stelle(u) < (beste ? stelle(beste) : Infinity)) beste = u;
  return beste;
}

function zirkelEinheit(z: AppZustand, e: Einstellungen, ort: Ort, zirkel: Zirkel, eing: EinheitEingabe): Einheit {
  const positionen: Position[] = [];
  for (const s of zirkel.stationen) {
    const u = zirkelStation(z, e, ort, s.muster, eing.jetzt, s.hinweis);
    if (!u) continue;
    const vorgabe = typeof s.vorgabe === 'number' ? s.vorgabe : Number.parseInt(s.vorgabe, 10) || 0;
    positionen.push({ ...neuePosition({ z, e, ort, jetzt: eing.jetzt }, { uebung: u, istErsatz: false }, zirkel.runden), zielWdh: vorgabe });
  }
  const bloecke: Block[] = positionen.length > 0
    ? [{ typ: 'zirkel', positionen, pauseSek: 0, zirkelId: zirkel.id, runden: zirkel.runden }]
    : [];
  const minuten = Number.parseInt(/\d+/.exec(zirkel.dauerHinweis)?.[0] ?? '0', 10);
  const aufwaermen = aufwaermenFuer(z, ort, bloecke, eing.jetzt).filter((a) => a.uebungId === '');
  return { ...leereEinheit(eing, 'zirkel'), aufwaermen, bloecke, geschaetzteDauerMin: ZEITBUDGET.aufwaermenMin + minuten };
}

// ---------- Eigene Workouts (Entscheidung 21.10.2026) ----------

// Einheit aus einem eigenen Workout. Übungen, die am Ort nicht gehen oder gesperrt sind, entfallen.
// Übungsliste: Ziele und Lasten wie in jeder Einheit, Kombi oder Klassisch wie gewählt. Zirkel: je
// Station die Vorgabe des Workouts, Runden und Stoppuhr wie bei den Katalog-Zirkeln.
export function workoutEinheit(z: AppZustand, w: EigenesWorkout, eing: EinheitEingabe): Einheit {
  const e = einstellungenVon(z);
  const ort = z.orte.find((o) => o.id === eing.ortId);
  if (!ort) return { ...leereEinheit(eing), name: w.name };
  const c: Kontext = { z, e, ort, jetzt: eing.jetzt, pause: trainingspause(z, eing.jetzt) };
  const eintraege = workoutAmOrt(z, w, ort.id, eing.jetzt).eintraege;
  if (w.art === 'zirkel') {
    const positionen = eintraege.map(({ eintrag, uebung }) =>
      ({ ...neuePosition(c, { uebung, istErsatz: false }, w.runden), zielWdh: eintrag.vorgabe }));
    const bloecke: Block[] = positionen.length > 0
      ? [{ typ: 'zirkel', positionen, pauseSek: 0, zirkelId: w.id, runden: w.runden }]
      : [];
    const minuten = Math.round((w.runden * positionen.length * WORKOUT.stationSek) / 60);
    const aufwaermen = aufwaermenFuer(z, ort, bloecke, eing.jetzt).filter((a) => a.uebungId === '');
    return {
      ...leereEinheit(eing, 'zirkel'), name: w.name, aufwaermen, bloecke,
      geschaetzteDauerMin: positionen.length > 0 ? ZEITBUDGET.aufwaermenMin + minuten : 0,
    };
  }
  const liste: Auswahl[] = eintraege.map(({ eintrag, uebung }) => ({ k: { uebung, istErsatz: false }, saetze: eintrag.saetze }));
  const { bloecke, format } = bildeBloecke(c, liste, eing.klassisch === true);
  const einheit: Einheit = setzeVorbelastung(z, { ...leereEinheit(eing, format), name: w.name, aufwaermen: aufwaermenFuer(z, ort, bloecke, eing.jetzt), bloecke });
  einheit.geschaetzteDauerMin = geschaetzteDauer(z, einheit);
  return einheit;
}

// Fälliger Zirkel bei Prognose ab 3: sobald die am höchsten priorisierten Muskeln 70 % ihres Ziels haben
// oder laut Prognose nur noch eine Einheit bleibt.
export function zirkelVorschlagen(z: AppZustand, jetzt: string, prognose: number, ortId: string): boolean {
  const e = einstellungenVon(z);
  const wocheId = isoWoche(jetzt);
  const woche = z.wochen.find((w) => w.id === wocheId);
  let faellig: number = ZIRKEL.proWoche[e.zirkelAnteil];
  if (e.zirkelAnteil === 'alle2Wochen' && wochenNummer(wocheId) % 2 !== 0) faellig = 0;
  const gemacht = z.einheiten.filter((x) => x.woche === wocheId && x.format === 'zirkel' && x.status === 'abgeschlossen').length;
  if (gemacht >= faellig || prognose < ZIRKEL.abPrognose || woche?.erholungswoche) return false;
  const erledigteEinheiten = woche?.einheiten ?? 0;
  if (prognose - erledigteEinheiten <= 1) return true;
  const ziele = wochenziele(z, prognose, ortId, jetzt);
  const erledigt = erledigtFuerPlanung(woche);
  // Maßgeblich sind die am höchsten priorisierten Muskeln (beim Standard „alle normal“ also alle).
  const hoechste = PRIORITAETEN.find((p) => MUSKELN.some((m) => e.prioritaeten[m] === p));
  return MUSKELN.filter((m) => e.prioritaeten[m] === hoechste && ziele[m] > 0)
    .every((m) => erledigt[m] >= ZIRKEL.vorschlagAbAnteilZiel * ziele[m]);
}

// ---------- Schnittstellen laut Spezifikation ----------

// Vorschlag der Prognose: gerundeter Schnitt der letzten 4 Wochen (seit der ersten Trainingswoche).
function prognoseDurchschnitt(z: AppZustand, e: Einstellungen, jetzt: string): number {
  const erste = z.wochen.map((w) => w.id).sort()[0];
  const wochen = Array.from({ length: WOCHENZIEL.durchschnittWochen }, (_, i) => isoWoche(plusTage(jetzt, -7 * (i + 1))))
    .filter((id) => erste !== undefined && id >= erste);
  if (wochen.length === 0) return e.ueblicheEinheiten;
  const summe = wochen.reduce((s, id) => s + (z.wochen.find((w) => w.id === id)?.einheiten ?? 0), 0);
  const { min, max } = PROFIL.einheitenProWoche;
  return begrenze(Math.round(summe / wochen.length), min, max);
}

export function startfragen(z: AppZustand, jetzt: string): StartfragenErgebnis {
  const e = einstellungenVon(z);
  const woche = z.wochen.find((w) => w.id === isoWoche(jetzt));
  const erledigteEinheiten = woche?.einheiten ?? 0;
  const ort = z.orte.find((o) => o.standard) ?? z.orte[0];
  const tage = verbleibendeTage(jetzt);
  const letzte = letzteEinheitZeit(z);
  const langePause = letzte !== undefined && stundenZwischen(letzte, jetzt) >= WOCHENZIEL.pacingAbStunden;

  // Gewählte Trainingstage (Wochenausblick): Prognose = erledigte + diese + noch folgende Tage;
  // „Morgen wieder?“ folgt den Tagen. Eine Pacing-Korrektur braucht es dann nicht.
  if (woche?.tage) {
    const heute = wochentag(jetzt);
    const { min, max } = PROFIL.einheitenProWoche;
    const prognose = begrenze(erledigteEinheiten + 1 + woche.tage.filter((t) => t > heute).length, min, max);
    return fragenErgebnis(z, e, jetzt, ort?.id ?? '', prognose, woche.tage.includes(heute + 1), false);
  }

  let prognoseAbfragen = !woche;
  let prognose = woche ? Math.max(woche.prognose, erledigteEinheiten + 1) : prognoseDurchschnitt(z, e, jetzt);
  if (woche && langePause) {
    const korrigiert = erledigteEinheiten + Math.max(1, Math.min(prognose - erledigteEinheiten, Math.ceil(tage / 2)));
    if (korrigiert < prognose) {
      prognoseAbfragen = true;
      prognose = korrigiert;
    }
  }
  const nachHeute = prognose - erledigteEinheiten - 1;
  const morgenWiederVorschlag = !langePause && nachHeute > 0 && nachHeute >= (tage - 1) / 2;
  return fragenErgebnis(z, e, jetzt, ort?.id ?? '', prognose, morgenWiederVorschlag, prognoseAbfragen);
}

function fragenErgebnis(z: AppZustand, e: Einstellungen, jetzt: string, ortId: string, prognose: number,
  morgenWiederVorschlag: boolean, prognoseAbfragen: boolean): StartfragenErgebnis {
  const probe = plane(z, { jetzt, ortId, prognose, morgenWieder: morgenWiederVorschlag, laenger: false });
  const ruhetagEmpfohlen = probe.budgetSaetze < EINHEIT.ruhetagUnterSaetzen;
  return {
    prognoseAbfragen,
    prognoseVorschlag: prognose,
    ortId,
    morgenWiederVorschlag,
    laengerAnbieten: e.laengerAnbieten && prognose <= ZEITBUDGET.laengerBisPrognose && probe.bedarfOffen,
    ruhetagEmpfohlen,
    zirkelVorschlag: zirkelVorschlagen(z, jetzt, prognose, ortId),
    finisherAnbieten: !ruhetagEmpfohlen && !istErholungswoche(z, jetzt) && probe.freieSaetze >= EINHEIT.freiFuerZirkelAbSaetzen,
  };
}

export function erstelleEinheit(z: AppZustand, eing: EinheitEingabe): Einheit {
  if (eing.dauerMin === undefined || eing.zirkelId) return plane(z, eing).einheit;
  // Wunschdauer (Entscheidung 31.10.2026): so viele Arbeitssätze, wie in die Minuten passen; Bauch und
  // Waden zählen hier mit, damit die geschätzte Dauer die Wunschdauer nicht überschreitet.
  let budget = arbeitssaetze(z, eing.dauerMin, eing.klassisch === true);
  let plan = plane(z, eing, budget);
  while (plan.einheit.geschaetzteDauerMin > eing.dauerMin && budget > 0) {
    budget -= 1;
    plan = plane(z, eing, budget);
  }
  return plan.einheit;
}

export function alternativen(z: AppZustand, einheit: Einheit, block: number, position: number):
  { uebungId: string; zielWdh: number; last?: number; bandStufe?: BandStufe }[] {
  const p = einheit.bloecke[block]?.positionen[position];
  const u = p && uebungVon(z, p.uebungId);
  const ort = z.orte.find((o) => o.id === einheit.ortId);
  if (!u || !ort) return [];
  const e = einstellungenVon(z);
  return alleUebungen(z)
    .filter((v) => v.muster === u.muster && v.id !== u.id && uebungErlaubt(e, ort, v, einheit.erstelltAm))
    .map((v) => ({ uebungId: v.id, ...startwerte(z, e, ort, v) }));
}

// Getauscht werden kann vor dem Start und im Training jede Übung, solange ihr erster Satz offen ist
// (Entscheidung 21.10.2026); Max-Tests nur vor dem Start.
export function kannTauschen(einheit: Einheit, block: number, position: number): boolean {
  const p = einheit.bloecke[block]?.positionen[position];
  if (!p) return false;
  if (einheit.status === 'geplant') return true;
  return einheit.status === 'laufend' && !p.istMaxTest && p.ergebnisse.length === 0 && p.feedback === undefined;
}

export function tausche(z: AppZustand, einheit: Einheit, block: number, position: number, uebungId: string): Einheit {
  if (!kannTauschen(einheit, block, position)) throw new Error('Tauschen geht nur vor dem ersten Satz der Übung.');
  if (!alternativen(z, einheit, block, position).some((a) => a.uebungId === uebungId)) {
    throw new Error(`Übung ${uebungId} ist hier keine Alternative.`);
  }
  const neu = structuredClone(einheit);
  const alt = neu.bloecke[block]!.positionen[position]!;
  const e = einstellungenVon(z);
  const ort = z.orte.find((o) => o.id === einheit.ortId)!;
  const u = uebungVon(z, uebungId)!;
  const urspruenglich = alt.getauschtVon ?? alt.uebungId;
  // Im Zirkel bleibt die Vorgabe der Station.
  const zirkel = neu.bloecke[block]!.typ === 'zirkel';
  const ersetzt: Position = {
    uebungId, saetze: alt.saetze, ...startwerte(z, e, ort, u), ...(zirkel ? { zielWdh: alt.zielWdh } : {}),
    ...(alt.istMaxTest ? { istMaxTest: true } : {}),
    ...(urspruenglich !== uebungId ? { getauschtVon: urspruenglich } : {}),
    ergebnisse: [],
  };
  neu.bloecke[block]!.positionen[position] = ersetzt;
  if (neu.format !== 'zirkel' && neu.status === 'geplant') neu.aufwaermen = aufwaermenFuer(z, ort, neu.bloecke, neu.erstelltAm);
  return setzeVorbelastung(z, neu);
}
