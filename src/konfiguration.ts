// Alle Zahlenwerte der Spezifikation an einer Stelle. Es sind Startwerte; Logik steht in src/logik/.
import type { Einstellungen, MusterId, Muskel, Prioritaet } from './logik/typen';

// Nutzerprofil und Onboarding
export const PROFIL = {
  einheitenProWoche: { min: 1, max: 6 },
  dauerMin: { min: 20, max: 90, schritt: 5 },
  // Wunschdauer vor dem Start mit −/+ (Entscheidung 31.10.2026)
  wunschdauerMin: { min: 15, max: 90, schritt: 5 },
  // Einstellbare Pausen je Art (Entscheidung 20.10.2026)
  pausenSek: { min: 30, max: 180, schritt: 15 },
  // Musterstufe ohne Testtag
  musterstufeNachLevel: { einsteiger: 3, fortgeschritten: 5, erfahren: 6 },
  // Persönliche Volumengrenze (Start) relativ zur Tabelle „Wochenziel pro Muskel“
  grenzeNachLevel: { einsteiger: -2, fortgeschritten: 0, erfahren: 2 },
  // Ziel „Kraft“ (Entscheidung 01.11.2026): Hauptvariante A jeder Grundbewegung mit Gewicht nutzt diesen
  // Bereich und kommt zweimal dran, bevor B einmal dran ist (A, A, B)
  kraftBereich: { von: 4, bis: 8 },
  kraftAVorB: 2,
  // Vorschlag für den Zirkel-Anteil nach den Zielen (nur im Onboarding)
  zirkelMitAusdauer: '1proWoche',
  zirkelSonst: 'alle2Wochen',
} as const;

// Standard seit 29.10.2026: alle Muskelgruppen normal (Entscheidung; vorher „Oberkörper betont“).
export const STANDARD_PRIORITAETEN: Record<Muskel, Prioritaet> = {
  Brust: 'normal', Ruecken: 'normal', Schultern: 'normal', Bizeps: 'normal', Trizeps: 'normal',
  Quadrizeps: 'normal', Gesaess: 'normal', HintereOS: 'normal',
  Bauch: 'normal', Waden: 'normal',
};

export const STANDARD_EINSTELLUNGEN: Einstellungen = {
  ziele: ['muskelaufbau', 'fitness'],
  level: 'fortgeschritten',
  ueblicheEinheiten: 3,
  standardDauerMin: 40,
  laengerAnbieten: true,
  prioritaeten: STANDARD_PRIORITAETEN,
  zielReserve: '1-3',
  zirkelAnteil: 'alle2Wochen',
  // Seit 03.12.2026 (Wunsch des Nutzers): klassisch 1 Min., Kombi 30 Sek. (vorher 90 / 60 / 60)
  pausenSek: { grund: 60, isolation: 60, supersatz: 30 },
  favoriten: [],
  ausgeschlossen: [],
  einschraenkungen: [],
  onboardingAbgeschlossen: false,
};

// Testtag: Startvarianten (Tabelle im Abschnitt Onboarding). Grenzen = höchstes Ergebnis einer
// Stufe (inklusive); darüber folgt die nächste Variante. vZug: Grenzen gelten ab 1 Wiederholung.
export const TESTTAG = {
  startzielAnteil: 0.7,
  hDruck: { grenzen: [0, 7, 20, 30], varianten: ['knieliegestuetz', 'liegestuetz_erhoeht_haende', 'liegestuetz', 'liegestuetz_fuesse_erhoeht', 'liegestuetz_band'] },
  vZug: { haengenSek: 20, grenzen: [3, 7, 14], varianten: ['scapula_pullups', 'negative_klimmzuege', 'klimmzug_band', 'chinup', 'klimmzug', 'klimmzug_gewicht'] },
  // Unter 12 (Untergrenze der Squats) startet Box Squats (Entscheidung 30.10.2026)
  Knie: { grenzen: [11, 14, 30], varianten: ['box_squat', 'kniebeuge', 'pausen_kniebeuge', 'goblet_squat'], ersatzOhneLast: 'bss_kg' },
  Rumpf: { grenzen: [29, 60], varianten: ['dead_bug', 'plank', 'hollow_hold'] },
  kalibrierungReserve: 3,
  minutenProTest: 3,              // geschätzte Dauer je Test (plus Aufwärmen)
  // Gewichtstests (Entscheidung 21.10.2026): je Muster die erste Übung, die am Ort geht. Gewicht
  // wählen, so viele saubere Wiederholungen wie möglich; gerechnet wird mit Reserve 1.
  lasttests: {
    hDruck: ['kh_bankdruecken', 'kh_bodendruecken'],
    vDruck: ['kh_schulterdruecken_sitzend', 'kh_schulterdruecken_stehend'],
    hZug: ['kh_rudern_einarmig', 'kh_rudern_vorgebeugt'],
    Knie: ['goblet_squat', 'kh_kniebeuge'],
    Huefte: ['kh_rdl'],
  } satisfies Partial<Record<MusterId, readonly string[]>>,
  lasttestReserve: 1,
  lasttestVorschlagAnteil: 0.25,  // vorbelegtes Gewicht: so weit oben im Lastraster
} as const;

// Startgewicht neuer Last-Übungen aus den Gewichtstests (Entscheidung 21.10.2026): Kraftschätzung
// der getesteten Übung des Basis-Musters ÷ deren Faktor × Faktor der Zielübung × Sicherheit. Faktoren
// sind vorsichtige Faustwerte je angezeigtem Gewicht (je Hand bzw. je Hantel); die erste Einheit bleibt
// ein Kalibrierungssatz, der das Gewicht korrigiert.
export const ABLEITUNG = {
  sicherheit: 0.9,
  faktoren: {
    kh_bankdruecken: { basis: 'hDruck', faktor: 1 },
    kh_bodendruecken: { basis: 'hDruck', faktor: 0.9 },
    kh_schraegbank: { basis: 'hDruck', faktor: 0.85 },
    kh_trizeps_liegend: { basis: 'hDruck', faktor: 0.35 },
    kh_schulterdruecken_sitzend: { basis: 'vDruck', faktor: 1 },
    kh_schulterdruecken_stehend: { basis: 'vDruck', faktor: 0.9 },
    arnold_press: { basis: 'vDruck', faktor: 0.8 },
    kb_schulterdruecken: { basis: 'vDruck', faktor: 0.9 },
    kh_trizeps_ueberkopf: { basis: 'vDruck', faktor: 0.75 },
    kh_kickback: { basis: 'vDruck', faktor: 0.3 },
    kh_seitheben: { basis: 'vDruck', faktor: 0.3 },
    kh_reverse_flys: { basis: 'vDruck', faktor: 0.25 },
    kh_rudern_einarmig: { basis: 'hZug', faktor: 1 },
    kh_rudern_vorgebeugt: { basis: 'hZug', faktor: 0.75 },
    kh_rudern_brustgestuetzt: { basis: 'hZug', faktor: 0.7 },
    kb_rudern: { basis: 'hZug', faktor: 1 },
    kh_curls: { basis: 'hZug', faktor: 0.45 },
    hammer_curls: { basis: 'hZug', faktor: 0.5 },
    konzentrationscurl: { basis: 'hZug', faktor: 0.4 },
    schraegbank_curls: { basis: 'hZug', faktor: 0.4 },
    goblet_squat: { basis: 'Knie', faktor: 1 },
    kh_kniebeuge: { basis: 'Knie', faktor: 0.6 },
    kh_ausfallschritt: { basis: 'Knie', faktor: 0.45 },
    kh_step_up: { basis: 'Knie', faktor: 0.4 },
    bss_kh: { basis: 'Knie', faktor: 0.4 },
    kh_wadenheben: { basis: 'Knie', faktor: 0.6 },
    kh_rdl: { basis: 'Huefte', faktor: 1 },
    kh_hip_thrust: { basis: 'Huefte', faktor: 1.6 },   // eine Hantel auf der Hüfte (Entscheidung 30.10.2026)
    kh_rdl_einbeinig: { basis: 'Huefte', faktor: 0.6 },
    // Ergänzung 09.11.2026 (neue Katalogübungen)
    kh_bankdruecken_einarmig: { basis: 'hDruck', faktor: 0.9 },
    kh_flys: { basis: 'hDruck', faktor: 0.3 },
    kh_boden_flys: { basis: 'hDruck', faktor: 0.3 },
    kh_schulterdruecken_einarmig: { basis: 'vDruck', faktor: 0.85 },
    kh_frontheben: { basis: 'vDruck', faktor: 0.3 },
    kh_upright_rows: { basis: 'vDruck', faktor: 0.35 },
    renegade_rows: { basis: 'hZug', faktor: 0.6 },
    kh_pullover: { basis: 'hZug', faktor: 0.6 },
    kh_shrugs: { basis: 'hZug', faktor: 1 },
    kh_frontkniebeuge: { basis: 'Knie', faktor: 0.5 },
    kh_sumo_squat: { basis: 'Knie', faktor: 1 },
    kh_split_squat: { basis: 'Knie', faktor: 0.45 },
    kh_ausfallschritt_rueck: { basis: 'Knie', faktor: 0.45 },
    kh_seit_ausfallschritt: { basis: 'Knie', faktor: 0.6 },
    kh_wadenheben_sitzend: { basis: 'Knie', faktor: 0.5 },
    kh_glute_bridge: { basis: 'Huefte', faktor: 1.3 },
    kh_kreuzheben: { basis: 'Huefte', faktor: 1 },
    kh_swing: { basis: 'Huefte', faktor: 0.6 },
    kb_kreuzheben: { basis: 'Huefte', faktor: 1.6 },
  } satisfies Record<string, { basis: MusterId; faktor: number }>,
} as const;

// Zeitbudget pro Einheit
export const ZEITBUDGET = {
  aufwaermenMin: 5,
  satzArbeitSek: 45,
  anteilGrundpause: 0.6,
  anteilIsolationspause: 0.4,
  echteSatzdauerAbEinheit: 5,     // gleitender Mittelwert über die letzten 5 Einheiten je Format
  laengerMin: 15,
  laengerBisPrognose: 2,
  // Einseitige Übungen (Gutachten 01.11.2026): beide Seiten nacheinander, also je Satz die Arbeitszeit
  // noch einmal (`satzArbeitSek`) zusätzlich
  einseitigZusatzSek: 45,
} as const;

// Wochenziel pro Muskel
export const WOCHENZIEL = {
  fraktionelleSaetzeProArbeitssatz: 1.7,
  anteilPrimaer: 1,
  anteilSekundaer: 0.5,
  // Muskeln, deren Übungen außerhalb des Zeitbudgets laufen: Sie zählen nicht in der Summe der Gewichte,
  // mit der das Wochenbudget verteilt wird (Entscheidung 01.11.2026)
  ausserhalbBudget: ['Bauch', 'Waden'] as readonly Muskel[],
  // Abnehmender Nutzen (Entscheidung 10.11.2026): Von den fraktionellen Sätzen eines Muskels in einem Training
  // zählen die ersten 6 voll für die Woche, jeder weitere nur halb (mehr bringt in einem Training wenig zusätzlich).
  // Die Erholung rechnet weiter mit allen Sätzen.
  vollBisSaetzeJeEinheit: 6,
  anteilDarueber: 0.5,
  // Erhaltung (Entscheidung 10.11.2026): Ist das Wochenziel eines Muskels schon erreicht, er aber erst an einem Tag
  // dieser Woche trainiert worden und wieder erholt, bekommt er im nächsten Training 2 bis 3 Sätze, solange die Woche
  // damit unter der Obergrenze der Priorität bleibt. Nicht in der Erholungswoche.
  erhaltungSaetze: { min: 2, max: 3 },
  erhaltungBisTrainingstage: 1,
  // Einmal pro Woche (Entscheidung 10.11.2026): Waden auf „sehr niedrig“ kommen höchstens in einem Training je
  // Woche, dann mit dem ganzen Wochenziel; das Ziel ist dafür höchstens 3 Sätze. Keine Erhaltungssätze.
  einmalProWoche: { muskeln: ['Waden'] as readonly Muskel[], prioritaet: 'sehrNiedrig' as Prioritaet, maxSaetze: 3 },
  prioritaet: {
    hoch: { gewicht: 1, untergrenze: 4, grenzeStart: 12, obergrenze: 20 },
    normal: { gewicht: 0.75, untergrenze: 4, grenzeStart: 10, obergrenze: 16 },
    niedrig: { gewicht: 0.5, untergrenze: 2, grenzeStart: 6, obergrenze: 10 },
    sehrNiedrig: { gewicht: 0.3, untergrenze: 2, grenzeStart: 4, obergrenze: 8 },
  } satisfies Record<Prioritaet, { gewicht: number; untergrenze: number; grenzeStart: number; obergrenze: number }>,
  durchschnittWochen: 4,          // Vorschlag der Prognose
  pacingAbStunden: 72,
} as const;

// Erzeugung einer Einheit
export const EINHEIT = {
  maxSaetzeProMuskel: 10,
  zuschlagGrunduebung: 0.3,
  zuschlagFavorit: 0.2,
  abschlagLetzteEinheit: 0.6,
  abschlagGleichesMuster: 0.6,    // gleiches Muster wie zuletzt für den Hauptmuskel (Klimmzug nach Rudern)
  maxUebungen: 6,                 // Übungen im Zeitbudget, Bauch und Waden kommen dazu
  // Mehr Zeit, fokussiert (Entscheidung 09.11.2026, ersetzt „Sätze obendrauf“ vom 31.10.2026): Bei längerer
  // Wunschdauer bekommen nur die schon geplanten Muskeln mehr, bis zu so vielen Sätzen je Muskel und Einheit
  // (auch über das Wochenziel), höchstens 3 Übungen je Muskel und 10 Übungen im Zeitbudget
  mehrZeit: { maxSaetzeProMuskel: 16, maxUebungenJeMuskel: 3, maxUebungen: 10 },
  // Höchstens 4 Sätze je Übung, auch bei 1 bis 2 Einheiten (Entscheidung 03.12.2026, vorher dort bis 5): mehr
  // Volumen kommt über eine weitere Übung statt über einen 5. Satz
  saetzeProUebung: { min: 2, max: 4 },
  // Dafür bei einer Prognose von 1 bis 2 bis zu 8 statt 6 Übungen im Zeitbudget (Entscheidung 03.12.2026)
  maxUebungenWenigEinheiten: { uebungen: 8, bisPrognose: 2 },
  minOffenerBedarf: 0.25,
  maxSaetzeBauchWaden: 3,
  // Vorbelastung (Entscheidung 02.11.2026): Hat der Hauptmuskel einer Übung in dieser Einheit schon
  // gearbeitet, liegt ihr Ziel so viele Wdh. tiefer (Halteübungen × PROGRESSION.sekProWdh Sek.)
  vorbelastungWeniger: 2,
  // Arme bei 1 bis 2 Einheiten (Entscheidung 01.11.2026): je eine Bizeps- und Trizepsübung mit 2 bis 3
  // Sätzen zusätzlich zum Zeitbudget, wenn für den Muskel noch Bedarf offen ist. Seit 10.11.2026 ebenso eine
  // Übung für die hinteren Oberschenkel (Beincurls), Entscheidung nach dem Routine-Check
  armeZusatzBisPrognose: 2,
  armeZusatzSaetze: { min: 2, max: 3 },
  armeZusatzMuster: ['Bizeps', 'Trizeps', 'Beinbeuger'] as readonly MusterId[],
  // Neue Übung (noch nie trainiert): beim ersten Mal höchstens so viele Sätze (Entscheidung 30.10.2026)
  maxSaetzeErstesMal: 3,
  // Abwechslung (Entscheidung 09.11.2026): Jedes 3. Training einer Grundübung mit Gewicht ersetzt eine
  // Körpergewichtsvariante desselben Musters die Hantelübung (z. B. Liegestütze statt Bankdrücken)
  kgAbwechslungJedesMal: 3,
  ruhetagUnterSaetzen: 6,
  freiFuerZirkelAbSaetzen: 3,
  finisherMin: { von: 10, bis: 15 },
  mobilityMin: 10,
  maxHauptvarianten: 2,
  // Variante B höchstens so viele Stufen über der Musterstufe (Entscheidung 30.10.2026)
  bMaxUeberMusterstufe: 1,
  zyklusWochen: 6,
} as const;

// Wechselnde Auswahl (Entscheidung 23.11.2026): Bauch, Bizeps und Trizeps haben statt der Hauptvarianten A
// und B bis zu `anzahl` Übungen; jedes Training kommt die, die am längsten nicht dran war. Gleichnamige
// Übungen mit und ohne Gewicht (Russian Twists, Dumbbell Russian Twists) zählen dabei als eine.
// Seit 03.12.2026 für alle Muster außer Kondition; beim Ziel „Kraft“ behalten die Grundbewegungen A und B.
export const ROTATION = {
  muster: ['hDruck', 'vDruck', 'hZug', 'vZug', 'Knie', 'Einbein', 'Huefte', 'Beinbeuger', 'Bizeps', 'Trizeps', 'Schulter',
    'BrustIso', 'Rumpf', 'Waden'] as readonly MusterId[],
  anzahl: 4,
  // Höchstens die Hälfte mit Gewicht, solange es genug andere gibt (nur hier, sonst wären es beim Bauch nur Hantelübungen)
  haelfteOhneGewicht: ['Rumpf', 'Bizeps', 'Trizeps'] as readonly MusterId[],
  // Wie schnell eine Übung wieder fällig wird (Entscheidung 03.12.2026): Gern doppelt so oft, Selten halb so oft
  faelligkeit: { gern: 2, ohne: 1, selten: 0.5, nie: 0.5 },
  // Noch nie trainiert zählt wie so viele Einheiten seit dem letzten Mal (also immer zuerst)
  nieTrainiert: 1e6,
  namensZusatz: ['Dumbbell', 'Weighted', 'Band', 'Barbell', 'Kettlebell'] as readonly string[],
} as const;

// Kombi-Runden: höchstens so viele Übungen je Runde (Pause nach der Runde = Supersatz-Pause)
export const KOMBI = {
  maxUebungen: 3,
} as const;

// Art der Übung nach Muster: Grundübung, Isolation, Zusatz (Bauch und Waden, außerhalb des
// Zeitbudgets) oder Kondition (nur Zirkel und Aufwärmen)
export const MUSTER_ART: Record<MusterId, 'grund' | 'isolation' | 'zusatz' | 'kondition'> = {
  hDruck: 'grund', vDruck: 'grund', hZug: 'grund', vZug: 'grund', Knie: 'grund', Einbein: 'grund', Huefte: 'grund',
  Beinbeuger: 'isolation', Bizeps: 'isolation', Trizeps: 'isolation', Schulter: 'isolation', BrustIso: 'isolation',
  Rumpf: 'zusatz', Waden: 'zusatz', Kondition: 'kondition',
};

// Ergänzungsmuster (Entscheidung 09.11.2026): Flys ergänzen das Drücken und ersetzen es nicht. Eine Übung
// des Musters kommt in eine Einheit nur, wenn dort schon eine Übung des genannten Musters gewählt ist (oder
// das Muster am Ort keine Übung hat). Sie zählt auch nicht als anderes Muster für den Abschlag.
export const ERGAENZUNG: Partial<Record<MusterId, MusterId>> = {
  BrustIso: 'hDruck',
};

// Körperhälfte je Muster für den allgemeinen Teil des Aufwärmens (Entscheidung 29.10.2026);
// Rumpf und Kondition zählen zu keiner Hälfte
export const KOERPERHAELFTE: Partial<Record<MusterId, 'oben' | 'unten'>> = {
  hDruck: 'oben', vDruck: 'oben', hZug: 'oben', vZug: 'oben', Bizeps: 'oben', Trizeps: 'oben', Schulter: 'oben', BrustIso: 'oben',
  Knie: 'unten', Einbein: 'unten', Huefte: 'unten', Beinbeuger: 'unten', Waden: 'unten',
};

// Fokus-Gruppen; Bauch ist immer erlaubt
export const FOKUS_GRUPPEN: Record<'oben' | 'unten', readonly Muskel[]> = {
  oben: ['Brust', 'Ruecken', 'Schultern', 'Bizeps', 'Trizeps'],
  unten: ['Quadrizeps', 'Gesaess', 'HintereOS', 'Waden'],
};

// Modus „Gezielte Ergänzung“ (Entscheidungen 02.01.2027): Der Nutzer wählt Muskelgruppen und Dauer; die
// Muskeln gelten als fit. Die Sätze verteilen sich nach `gewicht` auf die gewählten Bereiche.
export const GEZIELT = {
  bereiche: [
    { muskeln: ['Brust'], gewicht: 1 }, { muskeln: ['Ruecken'], gewicht: 1 }, { muskeln: ['Schultern'], gewicht: 1 },
    { muskeln: ['Bizeps'], gewicht: 1 }, { muskeln: ['Trizeps'], gewicht: 1 },
    { muskeln: ['Quadrizeps', 'Gesaess', 'HintereOS', 'Waden'], gewicht: 2 }, { muskeln: ['Bauch'], gewicht: 1 },
  ] as readonly { muskeln: readonly Muskel[]; gewicht: number }[],
  minSaetzeJeBereich: 3,            // immer, auch wenn die Wunschdauer dafür zu kurz ist
  maxUebungenJeGewicht: 3,          // mit höchstens 4 Sätzen je Übung also 12 Sätze je Muskel, Beine 24
  saetzeBreite: 3,                  // Beine: erst je 3 Sätze für die vier Beinmuskeln, dann bis 4
  genugSaetzeJeGewicht: 6,          // darunter der Hinweis, dass die Zeit knapp ist
  // Vorschlag für die Ausgewogenheit: Sätze je Muskel der letzten Tage in dieser App, dazu eine Schätzung, was das
  // Haupttraining (Freeletics, etwa 2-mal pro Woche) in dieser Zeit schon abdeckt
  ausgleichTage: 14,
  haupttrainingSaetze: { Quadrizeps: 6, Gesaess: 6, HintereOS: 6, Waden: 6, Bauch: 6, Brust: 6 } as Partial<Record<Muskel, number>>,
  budgetReserve: 1.25,              // Suche startet mit so viel mehr Sätzen und kürzt, bis die Dauer passt
  // Muskel, dem eine Ersatzübung zugute kommt (z. B. Chinups, wenn am Ort kein Bizeps-Curl geht)
  ersatzFuer: { vZug: 'Ruecken', Bizeps: 'Bizeps', Schulter: 'Schultern' } as Partial<Record<MusterId, Muskel>>,
} as const;

// Rangfolge der Lasttypen bei der Wahl der Hauptvarianten (kleiner = bevorzugt)
export const LASTTYP_RANG = { Last: 0, Band: 1, KG: 2, Zeit: 3 } as const;

// Übungen, die nur als Ersatz dienen (Entscheidung 30.10.2026): Sie sind am Ort nur möglich, wenn keines
// der genannten Utensilien dort ist (Floor Press nur ohne Bank, sonst Bankdrücken mit vollem Bewegungsumfang).
// Seit 09.11.2026 auch Boden-Flys (nur ohne Bank), Pullovers (nur ohne Klimmzugstange, Entscheidung
// 09.11.2026) und Swings mit Kurzhantel (nur ohne Kettlebell). Glute Bridges mit Hantel gehen seit
// 29.11.2026 auch mit Bank (Entscheidung 29.11.2026).
// Übungen nur als Lieblingsübung (Entscheidung 10.11.2026): Sie werden nie von selbst Hauptübung, auch nicht als
// neue Übung bei Zyklusbeginn; als Favorit und per Tausch bleiben sie möglich. Shrugs stehen bei „Schulter“, trainieren
// aber den Rücken und verdrängten sonst die Übungen für die seitliche und hintere Schulter.
// Seit 23.11.2026 auch Rutsch-Beincurls (zerkratzen den Boden) und Nordic Curls (brauchen eine Fußfixierung):
// Ohne Türanker entfallen eigene Beincurls dann; die hinteren Oberschenkel arbeiten im Kreuzheben mit.
export const NUR_ALS_FAVORIT: readonly string[] = ['kh_shrugs', 'sliding_leg_curl', 'sliding_leg_curl_einbeinig', 'nordic_curl'];

export const NUR_OHNE: Record<string, readonly string[]> = {
  kh_bodendruecken: ['BANK', 'SCHRAEG'],
  kh_boden_flys: ['BANK', 'SCHRAEG'],
  kh_pullover: ['STANGE'],
  kh_swing: ['KB'],
};

// Ersatz, wenn ein Muster am Ort keine Variante hat (der Reihe nach)
export const ERSATZ: Partial<Record<MusterId, readonly ({ uebung: string } | { muster: MusterId })[]>> = {
  vZug: [{ uebung: 'band_latzug' }, { uebung: 'tischrudern' }, { muster: 'hZug' }],
  Bizeps: [{ uebung: 'chinup' }, { uebung: 'tischrudern' }],
  Schulter: [{ muster: 'vDruck' }],
};

// Sperren nach Körperregion: gesperrte Muster und Übungen; Ausnahmen bleiben erlaubt
export const SPERREN_NACH_REGION: Record<string, { muster: readonly MusterId[]; uebungen: readonly string[]; ausnahmen: readonly string[] }> = {
  schulter: {
    muster: ['vDruck', 'Schulter', 'BrustIso'],
    uebungen: ['dips', 'bank_dips', 'archer_liegestuetz', 'wand_hs_liegestuetz', 'ringe_dips', 'kh_pullover', 'turkish_get_up',
      'kh_snatch', 'kh_clean_press', 'devil_press'],
    ausnahmen: [],
  },
  ellbogen: { muster: ['Bizeps', 'Trizeps'], uebungen: ['dips', 'bank_dips', 'ringe_dips'], ausnahmen: [] },
  handgelenk: {
    muster: [],
    uebungen: [
      'knieliegestuetz', 'liegestuetz_erhoeht_haende', 'liegestuetz', 'liegestuetz_fuesse_erhoeht', 'liegestuetz_band',
      'ringe_liegestuetz', 'archer_liegestuetz', 'diamond_liegestuetz', 'wand_hs_liegestuetz',
      'pike_liegestuetz', 'pike_erhoeht', 'burpees', 'mountain_climbers',
      'wand_liegestuetz', 'negative_liegestuetz', 'weite_liegestuetz', 'enge_liegestuetz', 'pike_erhoeht_haende',
      'wand_handstand', 'renegade_rows', 'plank_shoulder_taps', 'plank_jacks', 'squat_thrusts', 'inchworms', 'devil_press',
      'tisch_trizepsstrecken',
    ],
    ausnahmen: [],
  },
  untererRuecken: {
    muster: ['Huefte'], uebungen: ['kh_rudern_vorgebeugt', 'lh_rudern', 'kh_snatch', 'kb_clean', 'devil_press'],
    ausnahmen: ['glute_bridge', 'mini_glute_bridge', 'hip_thrust_einbeinig', 'glute_bridge_einbeinig', 'hip_thrust',
      'donkey_kicks', 'clamshells', 'band_walks'],
  },
  knie: {
    muster: ['Knie', 'Einbein', 'Beinbeuger'],
    uebungen: ['sprung_kniebeuge', 'skater', 'burpees', 'kh_thruster', 'jumping_lunges', 'tuck_jumps', 'squat_thrusts', 'kh_clean_press'],
    ausnahmen: [],
  },
  huefte: { muster: ['Einbein', 'Huefte'], uebungen: ['skater', 'cossack_squat', 'jumping_lunges'], ausnahmen: [] },
};

// Erholungsfenster: Fenster der höchsten Stufe, deren Grenze die fraktionellen Sätze der letzten
// Einheit überschreiten; ab 10 Sätzen 72 Std.
export const ERHOLUNG = {
  fenster: [
    { ueberSaetzen: 0, stunden: 24 },
    { ueberSaetzen: 3, stunden: 36 },
    { ueberSaetzen: 6, stunden: 48 },
  ],
  maxFenster: { abSaetzen: 10, stunden: 72 },
  zuschlagZuSchwerStunden: 24,
} as const;

// Zirkel
export const ZIRKEL = {
  volumenPrimaer: 0.5,
  volumenSekundaer: 0.25,
  abPrognose: 3,
  vorschlagAbAnteilZiel: 0.7,
  stationStufenUnterMuster: 2,
  hinweisMinBuchstaben: 5,     // Namensteile ab dieser Länge zählen beim Hinweis „… bevorzugt“
  proWoche: { aus: 0, alle2Wochen: 1, '1proWoche': 1, '2proWoche': 2 },
} as const;

// Progression pro Übung
export const PROGRESSION = {
  reserve: { leicht: 4, passend: 2, passendSchonend: 2.5, schwer: 1 },
  zielReserve: 1,
  zielReserveSchonend: 2,
  e1rmGlaettung: 0.5,
  e1rmTeiler: 30,
  // Ziele mit Wiederholungen sind gerade Zahlen (Entscheidung 09.11.2026; ungerade werden abgerundet, 11 auf 10).
  // Nach jeder Übung sagt der Nutzer „Leichter“, „Passt“ oder „Steigern“ (Entscheidung 03.12.2026, ersetzt die
  // Reserve-Frage und „+2 bei passend, +4 bei zu leicht“): „Passt“ hält das Ziel, „Steigern“ nimmt mehr Gewicht
  // bzw. die schwerere Variante, sonst 2 Wdh. (Halteübungen 5 Sek.) mehr; „Leichter“ 2 Wdh. (5 Sek.) weniger,
  // am unteren Ende des Bereichs leichteres Gewicht, Band oder Variante.
  wdhSchritt: 2,
  zielPlusSteigern: 2,
  zielMinusLeichter: 2,
  zeitPlusSteigern: 5,
  zeitMinusLeichter: 5,
  // „Steigern“ bei Last: das nächste Gewicht, wenn die Schätzung dort mindestens U − so viele im letzten Satz
  // zulässt oder das Ziel sonst über O stiege (Entscheidung 30.10.2026, seit 03.12.2026 für „Steigern“)
  leichtSchwererAbUnterU: 1,
  // „Steigern“ ohne Gewicht: stärkeres Band bzw. schwerere Variante, sobald der letzte Satz mindestens die Mitte
  // des Bereichs erreicht oder das Ziel sonst über O stiege (Annahme 03.12.2026)
  steigernVarianteAbAnteil: 0.5,
  dehnungLastEnde: 5,
  deutlichVerfehltUnterU: 2,
  // Letzter Satz zählt (Entscheidung 30.10.2026): fehlen dort mehr als so viele Wdh. (Sek.: × 5) zum Ziel,
  // sinkt das Ziel auf das Geschaffte
  letzterSatzToleranz: 2,
  // Im Training (Entscheidung 30.10.2026): bleibt ein Satz so viele Wdh. (Sek.: × 5) oder mehr unter dem
  // Ziel, zeigen die restlichen Sätze der Übung das Geschaffte als Ziel
  folgesatzSenkenAb: 2,
  sekProWdh: 5,
  // Wiederholungen, die jeder weitere Satz bei gleicher Last verliert; damit rechnet die Kraftschätzung
  // das Ziel für den letzten Satz (Steigerung und Laststeigerung)
  ermuedungProSatz: 1,
  eingewoehnungEinheiten: 2,
  // Leichteste Möglichkeit am Ort (keine leichtere Variante, Last oder Band): Das Ziel darf unter den
  // Bereich sinken, aber nicht unter diese Werte (Entscheidung 30.10.2026)
  minZielLeichteste: { wdh: 1, sek: 5 },
  neueVarianteReserve: 3,
  zwischenstufeAbStufen: 2,
  tempoAbsenkenSek: 3,
  startSeitSteigerung: 2,         // neue Variante: keine Eingewöhnung
  // Wenn die Last ausgeht: einseitige Variante desselben Musters (Kennzeichen in der Übungs-ID)
  einseitigKennzeichen: ['einbeinig', 'einarmig'] as readonly string[],
} as const;

// Persönliche Volumengrenze pro Muskel (Entscheidung 01.11.2026: „nur bei Stillstand“): −2, wenn die
// Leistung im Verlauf der letzten 4 Wochen fällt oder die Anstrengung hoch war; +2 nur, wenn sie über
// 4 Wochen stagniert und die Erholung gut ist; bei Fortschritt bleibt sie
export const VOLUMENGRENZE = {
  bewertenAbAnteilZiel: 0.8,
  stillstandWochen: 4,            // +2 frühestens so viele bewertete Wochen nach der letzten Änderung
  senkenAbstandWochen: 2,         // −2 frühestens so viele bewertete Wochen nach der letzten Änderung
  schritt: 2,
  minUeberUntergrenze: 2,
  maxUeberBestem: 4,
  bestesAusWochen: 4,
} as const;

// Leistungsverlauf (Entscheidung 01.11.2026): ein Maß für alle Lasttypen. Kapazität = Wiederholungen plus
// Reserve des Messsatzes; Leistungswert = Teiler + Kapazität (bei Last mal Gewicht, also die Kraftschätzung),
// so entspricht 1 Wdh. überall etwa 2 bis 3 %. Entschieden wird über die robuste Steigung der letzten 4 Wochen.
export const LEISTUNG = {
  wochen: 4,                      // Fenster des Verlaufs
  minSitzungen: 3,                // so viele vergleichbare Einheiten einer Variante im Fenster
  minSpanneTage: 10,              // und so weit auseinander
  steigtAb: 0.01,                 // Fortschritt: mehr als 1 % über 4 Wochen
  faelltMin: 0.03,                // gefallen: mindestens 3 % weniger über 4 Wochen …
  faelltFaktorFehler: 2,          // … und mehr als das Doppelte des Messfehlers der Steigung
} as const;

// Messsatz (Entscheidungen 01.11.2026, „sauberes Limit“): Der letzte Satz jeder Übung mit Wiederholungen
// endet bei dieser Reserve (Grundübungen 2, sonst bis zur letzten sauberen Wiederholung); bei Ziel-Reserve
// „2 bis 3“ eine mehr. Danach tippt der Nutzer die Reserve grob an (Entscheidung 09.11.2026, ersetzt 0 bis 5+):
// „Ging nichts mehr“, „Noch 1 bis 2“, „Noch 3 oder mehr“; gespeichert wird der Wert der Stufe.
export const MESSSATZ = {
  reserveGrund: 2,
  reserveIsolation: 0,
  plusSchonend: 1,
  stufen: { nichts: 0, einsBisZwei: 1.5, dreiOderMehr: 4 },
  reserveMax: 5,                  // größter gespeicherter Wert (ältere Einheiten: 0 bis 5)
  leichtAbReserve: 3,             // so viel Reserve oder mehr: „zu leicht“ („Noch 3 oder mehr“)
} as const;

// Erholungswochen und Trainingspause
export const ERHOLUNGSWOCHE = {
  musterMitAbfall: 2,             // Muster mit gefallenem Verlauf (Entscheidung 01.11.2026)
  // In der Erholungswoche 1 Wdh. (Halteübungen 5 Sek.) mehr Reserve: Ziel entsprechend niedriger,
  // Messsatz endet 1 früher; Ziel und Last der Variante bleiben unverändert
  reservePlus: 1,
  wochenOhneEntlastung: 10,
  entlastungUnterAnteil: 0.6,
  ueblichesVolumenWochen: 4,
  volumenAnteil: 0.5,
} as const;

export const TRAININGSPAUSE = {
  keineAnpassungBisTage: 7,
  leichtBisTage: 21,
  reserveNachPause: 3,
  wochenzielAnteil: 0.7,
  lastAbschlag: 0.1,
  wochenNachLangerPause: 2,
  // Rückkehr leistungsgesteuert (Entscheidung 01.11.2026): Liegt die erste Einheit einer Variante nach der
  // Pause bei mindestens diesem Anteil der Leistung davor, gelten wieder Ziel und Last von vor der Pause,
  // und die zweite Woche nach langer Pause hat kein verringertes Wochenziel mehr
  leistungZurueckAb: 0.95,
  // Ziel-Reserve 3 statt 1: erster Satz der ersten Einheit je Muster weniger (Entscheidung 20.10.2026)
  zielWeniger: 2,
  zeitWeniger: 10,
} as const;

// Max-Tests
export const MAXTEST = {
  abstandTage: 21,
  abstandTageWenigeEinheiten: 28,
  wenigeEinheitenBis: 2,
  weitereSaetzeAnteil: 0.5,
  // Höchstens bis auf so viele Sätze (Entscheidung 30.10.2026: keine Übung mit nur 1 Satz)
  minSaetzeNachTest: 2,
  rotation: ['hDruck', 'vZug', 'Knie', 'Rumpf'] as readonly MusterId[],
  // Übung des Testtags je Muster; spätere Tests nutzen dieselbe Übung wie der letzte Test
  uebungen: { hDruck: 'liegestuetz', vZug: 'klimmzug', Knie: 'kniebeuge', Rumpf: 'plank' } as Partial<Record<MusterId, string>>,
} as const;

// Backup
export const BACKUP = {
  format: 'fitness-app-backup',
  schemaVersion: 1,
  erinnerungWochen: 1,             // Wochen-Backup (Entscheidung 21.10.2026)
} as const;

// Trainings-Player (Paket 7)
export const PLAYER = {
  maxEingabe: 999,                // größte Zahl im Zähler per Tastatur (Entscheidung 30.10.2026)
  pauseVerlaengernSek: 30,
  vorlaufSek: 5,                    // Countdown und Stoppuhr: Zeit zum Bereitmachen (Entscheidung 29.10.2026)
  verlaufPunkte: 8,                 // kleine Kurve im ersten Satz: so viele letzte Einheiten
  reserveHaltenSek: { von: 5, bis: 10 },     // Hinweis bei Halteübungen
  // Signal am Pausenende: drei kurze Töne und Vibration (Millisekunden)
  ton: { frequenzHz: 880, dauerMs: 180, abstandMs: 120, anzahl: 3, lautstaerke: 0.3 },
  vibration: [200, 100, 200, 100, 400],
  startTonMs: 300,                  // ein Ton am Ende des Vorlaufs
} as const;

// Übergänge zwischen Bildschirmen (Entscheidung 29.10.2026): neue Seite gleitet kurz herein
// (vor von rechts, zurück von links), Tabs und Schritte im Training blenden ein, Blätter fahren hoch
export const UEBERGANG = {
  dauerMs: 240,
  blattMs: 260,
  versatzPx: 28,
  kurve: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
} as const;

// Bewertung der Übungen (Entscheidung 21.10.2026, „ausgewogen“). Seit 03.12.2026 (Entscheidung) drei Stufen statt
// 1 bis 5 Sternen: „Gern“, „Selten“, „Nie“; ohne Angabe normal. Gespeichert wird weiter eine Sternzahl (Gern 5,
// Selten 2, Nie 1); ältere Sterne zählen so: 4 und 5 Gern, 2 und 3 Selten, 1 Nie.
export const BEWERTUNG = {
  neutral: 3,                       // ohne Bewertung
  stufen: { gern: 5, selten: 2, nie: 1 },
  gernAbSterne: 4,
  seltenAbSterne: 2,
  // Zu- und Abschlag in Schritt 6 der Übungswahl (seit 03.12.2026 Selten −0,5 statt 2 Sterne −0,2)
  zuschlag: { 1: 0, 2: -0.5, 3: 0, 4: 0.1, 5: 0.2 },
  // 1 Stern: Ersatz der Hauptvariante mit höchstens 1 Stufe Abstand und mindestens 2 Sternen
  ersatzMaxStufen: 1,
  ersatzMinSterne: 2,
  // Zyklusbeginn: ab 4 Sternen bleibt die Nebenübung; ein Tausch nur gegen mindestens 3 Sterne
  // (bei einer Übung mit 1 oder 2 Sternen genügen 2)
  bleibtAbSterne: 4,
  tauschMinSterne: 3,
  // Sterne auf der Abschlussseite (Entscheidungen 29.10. und 30.10.2026): alle unbewerteten Übungen
  // (ohne Antwort höchstens 2-mal gefragt), dazu höchstens 2 bewertete nach 42 Tagen erneut
  auffrischenProTraining: 2,
  fragenOhneAntwort: 2,
  auffrischenTage: 42,
  // Lieblinge (ab 4 Sternen) setzen nach 2 Zyklen am Stück einen Zyklus aus; je Zyklus 1 neue Nebenübung
  pauseNachZyklen: 2,
  neueProZyklus: 1,
} as const;

// Eigene Workouts und Anpassen der erstellten Einheit (Entscheidungen 21.10.2026)
export const WORKOUT = {
  saetze: { min: 1, max: 10, standard: 3 },
  runden: { min: 1, max: 10, standard: 3 },
  vorgabe: { min: 1, max: 300, standardWdh: 10, standardSek: 30, schrittSek: 5 },
  maxUebungen: 20,
  vorschlaege: 5,                   // Vorschläge beim Ersetzen im Workout
  nameMaxZeichen: 40,
  stationSek: 40,                   // geschätzte Dauer je Station und Runde im eigenen Zirkel
} as const;

// Fortschritt (Paket 9)
export const FORTSCHRITT = {
  wochen: 6,                        // Balken je Muskel: aktuelle Woche und die 5 davor
  uebungVerlauf: 5,                 // „Dein Verlauf“ in der Übungsansicht: letzte Einheiten
} as const;

// Absturz eines Bildschirms (Entscheidungen 21.10.2026): neu aufbauen, dann neu laden, dann Hinweis
export const ABSTURZ = {
  sperreMs: 5_000,                  // erneuter Absturz desselben Bildschirms in dieser Zeit ⇒ nächste Stufe
} as const;
