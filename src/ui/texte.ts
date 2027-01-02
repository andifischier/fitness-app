// Anzeigenamen für IDs aus Datenmodell und Konfiguration, in der gewählten Sprache (Deutsch oder Englisch).
import { PROGRESSION } from '../konfiguration';
import type { Fortschrittshinweis } from '../logik/player';
import type { NaechstesMal, Rekord } from '../logik/progression';
import type {
  AppZustand, BandStufe, Einheit, Einstellungen, Feedback, MusterId, Muskel, Position, Prioritaet, Uebung, Utensil,
} from '../logik/typen';
import { BAND_NAMEN as BAND_DEUTSCH, uebungVon } from '../logik/verlauf';
import { aufwaermSchritt } from '../logik/aufwaermen';
import { fokusNachInhalt } from '../logik/heute';
import { zirkelName } from '../logik/workouts';
import { tr } from '../sprache';

export const MUSKEL_NAMEN: Record<Muskel, string> = {
  Brust: tr('Brust', 'Chest'), Ruecken: tr('Rücken', 'Back'), Schultern: tr('Schultern', 'Shoulders'), Bizeps: tr('Bizeps', 'Biceps'), Trizeps: tr('Trizeps', 'Triceps'),
  Quadrizeps: tr('Quadrizeps', 'Quads'), Gesaess: tr('Gesäß', 'Glutes'), HintereOS: tr('Hintere Oberschenkel', 'Hamstrings'), Bauch: tr('Bauch', 'Abs'), Waden: tr('Waden', 'Calves'),
};

// Anzeige (Entscheidung 23.11.2026): Quadrizeps, Gesäß, hintere Oberschenkel und Waden erscheinen als ein
// Bereich „Beine“; geplant wird weiter je Muskel. In den Prioritäten bleiben die Waden eine eigene Zeile, weil
// sie standardmäßig weniger Sätze bekommen (Annahme 23.11.2026).
export const BEINE: readonly Muskel[] = ['Quadrizeps', 'Gesaess', 'HintereOS', 'Waden'];
export interface Bereich { name: string; muskeln: readonly Muskel[] }
export const ANZEIGE_BEREICHE: readonly Bereich[] = [
  ...(['Brust', 'Ruecken', 'Schultern', 'Bizeps', 'Trizeps'] as const).map((m) => ({ name: MUSKEL_NAMEN[m], muskeln: [m] })),
  { name: tr('Beine', 'Legs'), muskeln: BEINE }, { name: tr('Bauch', 'Abs'), muskeln: ['Bauch'] },
];

export const MUSTER_NAMEN: Record<MusterId, string> = {
  hDruck: tr('Horizontales Drücken', 'Horizontal push'), vDruck: tr('Vertikales Drücken', 'Vertical push'), hZug: tr('Horizontales Ziehen', 'Horizontal pull'), vZug: tr('Vertikales Ziehen', 'Vertical pull'),
  Knie: tr('Kniedominant', 'Knee-dominant'), Einbein: tr('Einbeinig', 'Single-leg'), Huefte: tr('Hüftdominant', 'Hip-dominant'), Beinbeuger: tr('Beinbeuger', 'Leg curl'), Rumpf: tr('Rumpf und Bauch', 'Core and abs'),
  Bizeps: tr('Bizeps', 'Biceps'), Trizeps: tr('Trizeps', 'Triceps'), Schulter: tr('Seitliche und hintere Schulter', 'Side and rear delts'), BrustIso: tr('Brust isoliert', 'Chest isolation'), Waden: tr('Waden', 'Calves'), Kondition: tr('Kondition', 'Conditioning'),
};

// Hinweis im Equipment-Bildschirm, wenn ein Muster entfällt („Für Ziehen fehlt Equipment“)
export const MUSTER_FEHLT: Record<MusterId, string> = {
  hDruck: tr('Drücken', 'pushing'), vDruck: tr('Drücken über Kopf', 'overhead pressing'), hZug: tr('Rudern', 'rowing'), vZug: tr('Ziehen von oben', 'pulling from above'),
  Knie: tr('Kniebeugen', 'squats'), Einbein: tr('einbeinige Übungen', 'single-leg exercises'), Huefte: tr('Hüftübungen', 'hip exercises'), Beinbeuger: tr('Beinbeuger', 'Leg curl'), Rumpf: tr('Bauch', 'Abs'), Bizeps: tr('Bizeps', 'Biceps'),
  Trizeps: tr('Trizeps', 'Triceps'), Schulter: tr('Schultern', 'Shoulders'), BrustIso: tr('Brust isoliert', 'Chest isolation'), Waden: tr('Waden', 'Calves'), Kondition: tr('Kondition', 'Conditioning'),
};

export const PRIORITAET_NAMEN: Record<Prioritaet, string> = {
  hoch: tr('Hoch', 'High'), normal: 'Normal', niedrig: tr('Niedrig', 'Low'), sehrNiedrig: tr('Sehr niedrig', 'Very low'),
};

export const BAND_NAMEN: Record<BandStufe, string> = {
  leicht: tr(BAND_DEUTSCH.leicht, 'light'), mittel: tr(BAND_DEUTSCH.mittel, 'medium'),
  schwer: tr(BAND_DEUTSCH.schwer, 'heavy'), extraSchwer: tr(BAND_DEUTSCH.extraSchwer, 'extra heavy'),
};

// „Band schwer“ bzw. „heavy band“
export const bandText = (b: BandStufe) => tr(`Band ${BAND_NAMEN[b]}`, `${BAND_NAMEN[b]} band`);

// Gespeichert ist die Einheit immer deutsch („Wdh.“, „Sek.“); angezeigt wird sie in der gewählten Sprache.
export const einheitWort = (e: Uebung['bereich']['einheit']) => (e === 'Sek.' ? tr('Sek.', 'sec') : tr('Wdh.', 'reps'));

export const LASTTYP_NAMEN: Record<Uebung['lasttyp'], string> = {
  KG: tr('Körpergewicht', 'Bodyweight'), Band: 'Band', Last: tr('Gewicht (kg)', 'Weight (kg)'), Zeit: tr('Halten (Sek.)', 'Hold (sec)'),
};

export const ZIEL_NAMEN: Record<Einstellungen['ziele'][number], string> = {
  muskelaufbau: tr('Muskelaufbau', 'Build muscle'), fitness: tr('Fettabbau / Fitness allgemein', 'Fat loss / general fitness'), kraft: tr('Kraft', 'Strength'), ausdauer: tr('Ausdauer', 'Endurance'),
};

export const LEVEL_NAMEN: Record<Einstellungen['level'], string> = {
  einsteiger: tr('Einsteiger', 'Beginner'), fortgeschritten: tr('Fortgeschritten', 'Intermediate'), erfahren: tr('Erfahren', 'Advanced'),
};

export const ZIRKEL_ANTEIL_NAMEN: Record<Einstellungen['zirkelAnteil'], string> = {
  aus: tr('Aus', 'Off'), alle2Wochen: tr('Alle 2 Wochen', 'Every 2 weeks'), '1proWoche': tr('1x pro Woche', 'Once a week'), '2proWoche': tr('2x pro Woche', 'Twice a week'),
};

// Erster Buchstabe klein, Rest unverändert („Alle 2 Wochen“ wird „alle 2 Wochen“).
export const kleinerAnfang = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

export const RESERVE_NAMEN: Record<Einstellungen['zielReserve'], string> = {
  '1-3': tr('1 bis 3 Wdh. (Standard)', '1 to 3 reps (default)'), '2-3': tr('2 bis 3 Wdh. (schonender)', '2 to 3 reps (gentler)'),
};

// Schlüssel wie in SPERREN_NACH_REGION (konfiguration.ts)
export const REGION_NAMEN: Record<string, string> = {
  schulter: tr('Schulter', 'Shoulder'), ellbogen: tr('Ellbogen', 'Elbow'), handgelenk: tr('Handgelenk', 'Wrist'), untererRuecken: tr('Unterer Rücken', 'Lower back'),
  knie: tr('Knie', 'Knee'), huefte: tr('Hüfte', 'Hip'),
};

// Anzeigename eines Utensils; die Hantelbank-Einträge heißen in der UI kürzer.
export function utensilName(u: Utensil): string {
  if (u.id === 'BAND') return tr('Widerstandsbänder', 'Resistance bands');
  if (u.id === 'BANK') return tr('Hantelbank flach', 'Flat bench');
  if (u.id === 'SCHRAEG') return tr('Hantelbank verstellbar', 'Adjustable bench');
  return u.name;
}

// Equipment einer Übung als Text: „Kurzhanteln + Hantelbank flach oder Hantelbank verstellbar“
export function equipmentText(gruppen: string[][], utensilien: Utensil[]): string {
  if (gruppen.length === 0) return tr('Kein Equipment nötig', 'No equipment needed');
  const name = (id: string) => {
    const u = utensilien.find((x) => x.id === id);
    return u ? utensilName(u) : id;
  };
  return gruppen.map((g) => g.map(name).join(tr(' oder ', ' or '))).join(' + ');
}

// Datum „2026-11-30“ → „30.11.2026“
export function datumText(iso: string): string {
  const [j, m, t] = iso.slice(0, 10).split('-');
  return `${t}.${m}.${j}`;
}

export const FOKUS_NAMEN: Record<'ganz' | 'oben' | 'unten', string> = {
  ganz: tr('Ganzkörper', 'Full body'), oben: tr('Oberkörper', 'Upper body'), unten: tr('Unterkörper', 'Lower body'),
};

const WOCHENTAGE = [tr('Sonntag', 'Sunday'), tr('Montag', 'Monday'), tr('Dienstag', 'Tuesday'), tr('Mittwoch', 'Wednesday'), tr('Donnerstag', 'Thursday'), tr('Freitag', 'Friday'), tr('Samstag', 'Saturday')];
const MONATE = [tr('Januar', 'January'), tr('Februar', 'February'), tr('März', 'March'), 'April', tr('Mai', 'May'), tr('Juni', 'June'), tr('Juli', 'July'), 'August', 'September', tr('Oktober', 'October'), 'November', tr('Dezember', 'December')];

const tagVon = (iso: string) => {
  const [j = 0, m = 1, t = 1] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(j, m - 1, t));
};

// „2026-10-20T…“ → „Dienstag, 20. Oktober“
export function datumLang(iso: string): string {
  const d = tagVon(iso);
  return `${WOCHENTAGE[d.getUTCDay()]}, ${d.getUTCDate()}${tr('.', '')} ${MONATE[d.getUTCMonth()]}`;
}

// Ab wann etwas fällig ist: „ab heute“, „ab morgen“, „ab Donnerstag“ (innerhalb einer Woche), sonst „ab 12.11.“
export function abText(ab: string, jetzt: string): string {
  const tage = Math.round((tagVon(ab).getTime() - tagVon(jetzt).getTime()) / 86_400_000);
  if (tage <= 0) return tr('ab heute', 'from today');
  if (tage === 1) return tr('ab morgen', 'from tomorrow');
  if (tage < 7) return tr(`ab ${WOCHENTAGE[tagVon(ab).getUTCDay()]}`, `from ${WOCHENTAGE[tagVon(ab).getUTCDay()]}`);
  const [, m, t] = ab.slice(0, 10).split('-');
  return tr(`ab ${t}.${m}.`, `from ${t}.${m}.`);
}

// Sekunden als „12:05“
export function zeitText(sek: number): string {
  const s = Math.round(sek);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// Fraktionelle Sätze mit Dezimalkomma, auf halbe Sätze gerundet: „4,5“
export function saetzeText(n: number): string {
  return String(Math.round(n * 2) / 2).replace('.', ',');
}

// Lastanzeige laut Spezifikation „Equipment und Gewichtsstufen“
export function lastText(u: Uebung, werte: { last?: number; bandStufe?: BandStufe }): string | undefined {
  if (werte.bandStufe) return `${u.unterstuetzend ? tr('Unterstützung: ', 'Assistance: ') : ''}${bandText(werte.bandStufe)}`;
  if (werte.last === undefined) return undefined;
  const kg = `${String(Math.round(werte.last * 100) / 100).replace('.', ',')} kg`;
  const braucht = (id: string) => u.equipment.some((g) => g.includes(id));
  if (braucht('LH')) return tr(`${kg} gesamt`, `${kg} total`);
  if (braucht('STANGE')) return `+${kg}`;
  return u.anzahlGewichte === 2 ? tr(`${kg} je Hand`, `${kg} per hand`) : kg;
}

// Lastanzeige zweigeteilt für das Training: große Zahl und Zusatz („16 kg“ und „je Hand“).
export function lastTeile(u: Uebung, werte: { last?: number; bandStufe?: BandStufe }):
  { titel: string; gross: string; klein?: string } | undefined {
  if (werte.bandStufe) {
    return { titel: 'Band', gross: BAND_NAMEN[werte.bandStufe], ...(u.unterstuetzend ? { klein: tr('zur Unterstützung', 'for assistance') } : {}) };
  }
  const text = lastText(u, werte);
  if (!text) return undefined;
  const [gross, ...rest] = text.split(' kg');
  const klein = rest.join(' kg').trim();
  if (gross!.startsWith('+')) return { titel: tr('Gewicht', 'Weight'), gross: `${gross} kg`, klein: tr('zusätzlich', 'added') };
  return { titel: tr('Gewicht', 'Weight'), gross: `${gross} kg`, ...(klein ? { klein } : {}) };
}

// Muskelgruppen einer Einheit für die Kurzbeschreibung („Brust, Rücken, Beine, Arme“)
const GRUPPEN: [string, Muskel[]][] = [
  [tr('Brust', 'Chest'), ['Brust']], [tr('Rücken', 'Back'), ['Ruecken']], [tr('Schultern', 'Shoulders'), ['Schultern']], [tr('Arme', 'Arms'), ['Bizeps', 'Trizeps']],
  [tr('Beine', 'Legs'), ['Quadrizeps', 'Gesaess', 'HintereOS', 'Waden']], [tr('Bauch', 'Abs'), ['Bauch']],
];

export function muskelgruppenText(muskeln: Iterable<Muskel>): string {
  const alle = new Set(muskeln);
  return GRUPPEN.filter(([, ms]) => ms.some((m) => alle.has(m))).map(([name]) => name).join(', ');
}

// ---------- Übungsfeedback und Abschluss (Paket 8) ----------

// Die drei Wünsche für das nächste Mal (Entscheidung 03.12.2026, ersetzt „zu leicht / passend / zu schwer“),
// in der Reihenfolge Leichter, Passt, Steigern; Halteübungen in Sekunden.
export function feedbackOptionen(inSek: boolean): { wert: Feedback; titel: string; text: string }[] {
  const minus = inSek ? tr(`${PROGRESSION.zeitMinusLeichter} Sek.`, `${PROGRESSION.zeitMinusLeichter} sec`) : tr(`${PROGRESSION.zielMinusLeichter} Wiederholungen`, `${PROGRESSION.zielMinusLeichter} reps`);
  const plus = inSek ? tr(`${PROGRESSION.zeitPlusSteigern} Sek.`, `${PROGRESSION.zeitPlusSteigern} sec`) : tr(`${PROGRESSION.zielPlusSteigern} Wiederholungen`, `${PROGRESSION.zielPlusSteigern} reps`);
  return [
    { wert: 'schwer', titel: tr('Leichter', 'Easier'), text: tr(`Nächstes Mal ${minus} weniger, wenn nötig leichter.`, `Next time ${minus} fewer, lighter if needed.`) },
    { wert: 'passend', titel: tr('Passt', 'Good'), text: tr('Nächstes Mal genauso.', 'Same again next time.') },
    { wert: 'leicht', titel: tr('Steigern', 'Harder'), text: tr(`Nächstes Mal schwerer, sonst ${plus} mehr.`, `Next time heavier, otherwise ${plus} more.`) },
  ];
}

// Folgetext unter dem Feedback: „Nächstes Mal: 16 kg je Hand, Ziel 11 je Satz.“ (Entscheidung 30.10.2026:
// das Ziel gilt für alle Sätze, gemessen am letzten)
export function naechstesMalText(u: Uebung, n: NaechstesMal): string {
  if (n.kalibrierung) return tr(`Nächstes Mal: ${u.name}, das Gewicht wählst du im ersten Satz.`, `Next time: ${u.name}, you choose the weight in the first set.`);
  const ziel = tr(`Ziel ${n.zielWdh}${u.bereich.einheit === 'Sek.' ? ' Sek.' : ''} je Satz`, `target ${n.zielWdh}${u.bereich.einheit === 'Sek.' ? ' sec' : ''} per set`);
  const teile = [n.neueVariante ? u.name : undefined, lastText(u, n), ziel].filter(Boolean).join(', ');
  return tr(`Nächstes Mal: ${teile}.${n.langsam ? ` ${PROGRESSION.tempoAbsenkenSek} Sek. absenken.` : ''}`, `Next time: ${teile}.${n.langsam ? ` Lower for ${PROGRESSION.tempoAbsenkenSek} sec.` : ''}`);
}

// Sätze einer Einheit für „Dein Verlauf“: aufeinanderfolgende Sätze mit gleicher Last zusammen,
// z. B. „16 kg je Hand × 10, 9 · 14 kg je Hand × 8“, ohne Last „10, 9 Wdh.“.
export function saetzeMitLast(u: Uebung, saetze: { wert: number; last?: number; bandStufe?: BandStufe }[]): string {
  const gruppen: { last?: string; werte: number[] }[] = [];
  for (const s of saetze) {
    const last = lastText(u, s);
    const letzte = gruppen.at(-1);
    if (letzte && letzte.last === last) letzte.werte.push(s.wert);
    else gruppen.push({ last, werte: [s.wert] });
  }
  return gruppen.map((g) => (g.last ? `${g.last} × ${g.werte.join(', ')}` : `${g.werte.join(', ')} ${einheitWort(u.bereich.einheit)}`)).join(' · ');
}

const kgZahl = (kg: number) => `${String(Math.round(kg * 100) / 100).replace('.', ',')} kg`;

// Zeile eines Rekords im Abschluss: Name und Wert („18 kg × 10“, „12 Wdh.“, „Max-Test 25 Wdh.“, „11:40“).
export function rekordZeile(z: AppZustand, einheit: Einheit, r: Rekord): { name: string; wert: string } {
  if (r.art === 'zirkel') {
    return { name: einheit.name ?? zirkelName(z, r.zirkelId) ?? tr('Zirkel', 'Circuit'), wert: zeitText(r.wert) };
  }
  const u = r.uebungId ? uebungVon(z, r.uebungId) : undefined;
  const name = u?.name ?? r.uebungId ?? '';
  const einheitText = einheitWort(u?.bereich.einheit ?? 'Wdh.');
  if (r.art === 'maxTest') return { name, wert: tr(`Max-Test ${r.wert} ${einheitText}`, `Max test ${r.wert} ${einheitText}`) };
  if (r.art === 'kraft') {
    // Bester Satz: höchste Kraftschätzung (die Reserve ist für alle Sätze einer Übung gleich).
    const p = einheit.bloecke.flatMap((b) => b.positionen).find((x) => x.uebungId === r.uebungId && !x.istMaxTest);
    const saetze = (p?.ergebnisse ?? []).map((s) => ({ kg: s.last ?? p?.last, wdh: s.wdh ?? 0 }))
      .filter((s): s is { kg: number; wdh: number } => s.kg !== undefined);
    const bester = saetze.reduce<{ kg: number; wdh: number } | undefined>(
      (b, s) => (!b || s.kg * (1 + s.wdh / PROGRESSION.e1rmTeiler) > b.kg * (1 + b.wdh / PROGRESSION.e1rmTeiler) ? s : b), undefined);
    return { name, wert: bester ? `${kgZahl(bester.kg)} × ${bester.wdh}` : kgZahl(r.wert) };
  }
  return { name, wert: `${r.wert} ${einheitWort(r.art === 'sekunden' ? 'Sek.' : 'Wdh.')}` };
}

// ---------- Fortschritt und Verlauf (Paket 9) ----------

export const FEEDBACK_NAMEN: Record<Feedback, string> = { leicht: tr('Zu leicht', 'Too easy'), passend: tr('Passend', 'Just right'), schwer: tr('Zu schwer', 'Too hard') };

const MONATE_KURZ = ['Jan', 'Feb', tr('Mär', 'Mar'), 'Apr', tr('Mai', 'May'), 'Jun', 'Jul', 'Aug', 'Sep', tr('Okt', 'Oct'), 'Nov', tr('Dez', 'Dec')];

// „2026-10-20…“ → „Okt“
export function monatKurz(iso: string): string {
  return MONATE_KURZ[Number(iso.slice(5, 7)) - 1] ?? '';
}

// „2026-W41“ → „KW 41“
export function kwText(wocheId: string): string {
  return tr(`KW ${Number(wocheId.split('-W')[1])}`, `Wk ${Number(wocheId.split('-W')[1])}`);
}

// Zuwachs seit dem ersten Max-Test: „+3 seit Start“, „+15 Sek. seit Start“, „−2 seit Start“
export function seitStartText(wert: number, einheit: 'Wdh.' | 'Sek.'): string {
  const zahl = wert < 0 ? `−${-wert}` : `+${wert}`;
  return tr(`${zahl}${einheit === 'Sek.' ? ' Sek.' : ''} seit Start`, `${zahl}${einheit === 'Sek.' ? ' sec' : ''} since start`);
}

// Hinweis unter den Wochenbalken: „KW 41 nur 2 Einheiten, zählt als Entlastung.“
export function entlastungText(wocheId: string, einheiten: number, erholungswoche: boolean): string {
  const kw = kwText(wocheId);
  if (erholungswoche) return tr(`${kw} Erholungswoche, zählt als Entlastung.`, `${kw} was a recovery week, counts as a deload.`);
  if (einheiten === 0) return tr(`${kw} ohne Training, zählt als Entlastung.`, `${kw} without training, counts as a deload.`);
  return tr(`${kw} nur ${einheiten} ${einheiten === 1 ? 'Einheit' : 'Einheiten'}, zählt als Entlastung.`, `${kw} only ${einheiten} ${einheiten === 1 ? 'session' : 'sessions'}, counts as a deload.`);
}

// „0 von 1 Einheit“, „2 von 3 Einheiten“ (Wochenstand auf Heute)
export function einheitenText(erledigt: number, geplant: number): string {
  return tr(`${erledigt} von ${geplant} ${geplant === 1 ? 'Einheit' : 'Einheiten'}`, `${erledigt} of ${geplant} ${geplant === 1 ? 'session' : 'sessions'}`);
}

// Name einer Einheit: eigenes Workout, Zirkelname, „Testtag“ oder Fokus („Ganzkörper“)
export function einheitName(z: AppZustand, e: Einheit): string {
  if (e.name) return e.name;
  if (e.ergaenzung) {
    const namen = ANZEIGE_BEREICHE.filter((b) => b.muskeln.some((m) => e.ergaenzung!.includes(m))).map((b) => b.name);
    return namen.length <= 3 ? namen.join(', ') : tr('Gezielte Ergänzung', 'Targeted add-on');
  }
  if (e.format === 'test') return tr('Testtag', 'Test day');
  if (e.format === 'zirkel') return zirkelName(z, e.bloecke[0]?.zirkelId) ?? tr('Zirkel', 'Circuit');
  return FOKUS_NAMEN[fokusNachInhalt(z, e)];
}

// Sätze einer Übung im Verlauf: „16 kg je Hand · 12, 11, 10 Wdh.“; wechselt die Last innerhalb der
// Übung (z. B. nach dem Kalibrierungssatz), steht sie bei jedem Satz: „10 Wdh. mit 12 kg je Hand, …“.
export function saetzeZeile(u: Uebung, p: Position): string {
  const inSek = u.bereich.einheit === 'Sek.';
  const werte = p.ergebnisse.map((s) => (inSek ? s.sek ?? s.wdh : s.wdh ?? s.sek) ?? 0);
  const lasten = p.ergebnisse.map((s) => lastText(u, { last: s.last ?? p.last, bandStufe: s.bandStufe ?? p.bandStufe }));
  const einheit = einheitWort(u.bereich.einheit);
  if (lasten.every((l) => l === lasten[0])) return [lasten[0], `${werte.join(', ')} ${einheit}`].filter(Boolean).join(' · ');
  return werte.map((w, i) => `${w} ${einheit}${lasten[i] ? tr(` mit ${lasten[i]}`, ` with ${lasten[i]}`) : ''}`).join(', ');
}

// „3 × Ziel 10 · 16 kg je Hand“; Halteübungen in Sekunden, Max-Test ohne Ziel.
// Ohne bekannte Last steht statt der kleinsten Last, dass das Gewicht im ersten Satz gewählt wird;
// mit einem Vorschlag aus den Gewichtstests „etwa 8 kg je Hand“ (Entscheidungen 21.10.2026).
export function detailText(u: Uebung, p: Position, anzeige: 'bekannt' | 'vorschlag' | 'waehlen' = 'bekannt'): string {
  if (p.istMaxTest) return u.bereich.einheit === 'Sek.' ? tr('Max-Test · so lange wie möglich', 'Max test · as long as possible') : tr('Max-Test · so viele wie möglich', 'Max test · as many as possible');
  const ziel = u.bereich.einheit === 'Sek.' ? tr(`Ziel ${p.zielWdh} Sek.`, `Target ${p.zielWdh} sec`) : tr(`Ziel ${p.zielWdh}`, `Target ${p.zielWdh}`);
  const text = lastText(u, p);
  const last = anzeige === 'bekannt' || p.last === undefined ? text
    : anzeige === 'vorschlag' ? tr(`etwa ${text}`, `about ${text}`) : tr('Gewicht wählst du im 1. Satz', 'you choose the weight in set 1');
  return [`${p.saetze} × ${ziel}`, last].filter(Boolean).join(' · ');
}

// Zirkel-Vorgabe aus dem Katalog; reine Zahlen bekommen die Einheit der Übung.
export function vorgabeText(u: Uebung, vorgabe: string | undefined): string {
  if (!vorgabe) return '';
  return /^\d+$/.test(vorgabe) ? `${vorgabe} ${einheitWort(u.bereich.einheit)}`
    : tr(vorgabe, vorgabe.replace('Sek.', 'sec').replace('je Seite', 'per side'));
}

export const TAGE_KURZ = [tr('Mo', 'Mon'), tr('Di', 'Tue'), tr('Mi', 'Wed'), tr('Do', 'Thu'), tr('Fr', 'Fri'), tr('Sa', 'Sat'), tr('So', 'Sun')];

// „2026-10-21“ (Wochentag 2) → „Mi, 21.10.“
export function tagText(datum: string, tag: number): string {
  const [, m, t] = datum.slice(0, 10).split('-');
  return `${TAGE_KURZ[tag]}, ${t}.${m}.`;
}

// Fortschritt im ersten Satz (Entscheidung 21.10.2026): „Letztes Mal 9 · heute 10“ (letzter Satz der
// letzten Einheit) und darunter, was als Nächstes kommt: „Ab 12 in allen Sätzen: mehr Gewicht“
// (Entscheidung 30.10.2026: gemessen am letzten Satz).
export function fortschrittZeilen(h: Fortschrittshinweis): { jetzt: string; danach: string } {
  const e = h.inSek ? tr(' Sek.', ' sec') : '';
  const jetzt = [h.letztesMal !== undefined ? tr(`Letztes Mal ${h.letztesMal}${e}`, `Last time ${h.letztesMal}${e}`) : tr('Erstes Mal', 'First time'), tr(`heute ${h.heute}${e}`, `today ${h.heute}${e}`)].join(' · ');
  const folge = {
    gewicht: tr('mehr Gewicht', 'more weight'),
    variante: h.naechste ?? tr('die nächste Stufe', 'the next level'),
    langsam: tr('erst langsames Absenken, dann die nächste Stufe', 'slow lowering first, then the next level'),
    band: tr('das nächste Band', 'the next band'),
    bandLeichter: tr('weniger Unterstützung', 'less assistance'),
  }[h.schritt];
  return { jetzt, danach: tr(`Ab ${h.ab}${e} in allen Sätzen: ${folge}`, `From ${h.ab}${e} in all sets: ${folge}`) };
}

// ---------- Aufwärmen ----------
// Die Zeilen sind deutsch gespeichert (die App liest Zahlen und Zusätze daraus); übersetzt wird nur die Anzeige.

const JE_ENGLISCH: Record<string, string> = {
  'je Seite': 'per side', 'je Bein': 'per leg', 'je Arm': 'per arm', 'je Richtung': 'per direction',
};
export const jeText = (je: string) => tr(je, JE_ENGLISCH[je] ?? je);

export const aufwaermName = (name: string) => tr(name, name.replace('vom Boden', 'from the Floor'));

// Zusatz des Aufwärmsatzes: „8 kg“, „leichtes Gewicht“, „Band schwer“ (früher auch „leichtere Variante“)
export function aufwaermLast(last: string): { titel: string; wert: string } {
  if (last.endsWith('Variante')) return { titel: tr('Ausführung', 'Variation'), wert: tr(last, 'easier variation') };
  const stufe = (Object.keys(BAND_DEUTSCH) as BandStufe[]).find((b) => last === `Band ${BAND_DEUTSCH[b]}`);
  if (stufe) return { titel: 'Band', wert: BAND_NAMEN[stufe] };
  return { titel: tr('Gewicht', 'Weight'), wert: last === 'leichtes Gewicht' ? tr(last, 'light weight') : last };
}

// Ganze Zeile: „30 Sek. Kneeling Hip Flexor Stretch je Seite“ → „30 sec Kneeling Hip Flexor Stretch per side“
export function aufwaermText(zeile: string): string {
  const s = aufwaermSchritt(zeile);
  const menge = s.sek !== undefined ? `${s.sek} sec` : s.wdh !== undefined ? String(s.wdh) : undefined;
  const last = s.last && aufwaermLast(s.last);
  const zusatz = last ? `: ${last.titel === 'Band' ? `${last.wert} band` : last.wert}` : '';
  return tr(zeile, [menge, aufwaermName(s.name), s.je && jeText(s.je)].filter(Boolean).join(' ') + zusatz);
}
