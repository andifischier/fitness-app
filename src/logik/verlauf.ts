// Gemeinsame Hilfen für Planung und Progression: Einstellungen, Verlauf der Einheiten, Erholung,
// Trainingspause, Kraftschätzung und Fälligkeit der Max-Tests. Rein und deterministisch.
import { BEWERTUNG, ERHOLUNG, MAXTEST, MESSSATZ, MUSTER_ART, PROGRESSION, STANDARD_EINSTELLUNGEN, TRAININGSPAUSE } from '../konfiguration';
import { stundenZwischen } from './datum';
import { alleUebungen, uebungErlaubt } from './equipment';
import type {
  AppZustand, BandStufe, Einheit, Einstellungen, Feedback, MuskelZustand, MusterId, Ort, Position, Sterne, Uebung,
} from './typen';

export const BAND_NAMEN: Record<BandStufe, string> = {
  leicht: 'leicht', mittel: 'mittel', schwer: 'schwer', extraSchwer: 'extra schwer',
};

// Band, mit dem eine Position tatsächlich trainiert wurde: das des ersten Satzes (im Satz änderbar,
// Entscheidung 14.11.2026), sonst das geplante.
export const bandVon = (p: Position): BandStufe | undefined => p.ergebnisse[0]?.bandStufe ?? p.bandStufe;

export function einstellungenVon(z: AppZustand): Einstellungen {
  return z.einstellungen[0] ?? STANDARD_EINSTELLUNGEN;
}

// Bewertung einer Übung als Stufe (Entscheidung 03.12.2026): Gern, Selten, Nie; ohne Bewertung keine.
export type Gefallen = 'gern' | 'selten' | 'nie';
export function gefallenVon(e: Einstellungen, uebungId: string): Gefallen | undefined {
  const s = e.bewertungen?.[uebungId];
  if (s === undefined) return undefined;
  return s >= BEWERTUNG.gernAbSterne ? 'gern' : s >= BEWERTUNG.seltenAbSterne ? 'selten' : 'nie';
}

// Wirksame Sterne für die Planung: Gern 5, Selten 2, Nie 1, ohne Bewertung 3 (neutral). Ältere Sterne zählen
// nach ihrer Stufe (4 wie 5, 3 wie 2).
export function sterneVon(e: Einstellungen, uebungId: string): Sterne {
  const g = gefallenVon(e, uebungId);
  return g ? BEWERTUNG.stufen[g] : BEWERTUNG.neutral;
}

// Modus „Gezielte Ergänzung“ (Entscheidung 02.01.2027)
export function istErgaenzung(z: AppZustand): boolean {
  return einstellungenVon(z).modus === 'ergaenzung';
}

export function uebungVon(z: AppZustand, id: string): Uebung | undefined {
  return alleUebungen(z).find((u) => u.id === id);
}

export const einheitZeit = (e: Einheit) => e.gestartetAm ?? e.erstelltAm;

// Abgeschlossene und abgebrochene Einheiten, älteste zuerst.
export function fertigeEinheiten(z: AppZustand): Einheit[] {
  return z.einheiten
    .filter((e) => e.status === 'abgeschlossen' || e.status === 'abgebrochen')
    .sort((a, b) => (einheitZeit(a) < einheitZeit(b) ? -1 : einheitZeit(a) > einheitZeit(b) ? 1 : 0));
}

export function letzteEinheitZeit(z: AppZustand): string | undefined {
  const letzte = fertigeEinheiten(z).at(-1);
  return letzte ? einheitZeit(letzte) : undefined;
}

// ---------- Erholung ----------

export function erholungsfenster(dosis: number, zuSchwer: boolean): number {
  if (dosis <= 0) return 0;
  const stunden = dosis >= ERHOLUNG.maxFenster.abSaetzen
    ? ERHOLUNG.maxFenster.stunden
    : ERHOLUNG.fenster.filter((f) => dosis > f.ueberSaetzen).at(-1)?.stunden ?? 0;
  return stunden + (zuSchwer ? ERHOLUNG.zuschlagZuSchwerStunden : 0);
}

export function istErholt(mz: MuskelZustand | undefined, jetzt: string): boolean {
  if (!mz?.letzteBelastung) return true;
  return stundenZwischen(mz.letzteBelastung, jetzt) >= erholungsfenster(mz.letzteDosis, mz.letzteSchwer);
}

// ---------- Kraftschätzung ----------

export function e1rm(last: number, wdh: number, reserve: number): number {
  return last * (1 + (wdh + reserve) / PROGRESSION.e1rmTeiler);
}

// Wiederholungen, die die Schätzung bei dieser Last und Reserve zulässt.
export function wdhBei(e1rmWert: number, last: number, reserve: number): number {
  return Math.floor(PROGRESSION.e1rmTeiler * (e1rmWert / last - 1) + 1e-6) - reserve;
}

// Ziel mit Wiederholungen auf die 2er-Stufen bringen (Entscheidung 09.11.2026): ungerade Werte werden
// abgerundet (11 auf 10), damit ein Ziel nie über dem liegt, was die Schätzung zulässt; mindestens 1.
export function wdhStufe(x: number): number {
  const s = PROGRESSION.wdhSchritt;
  return x >= s ? Math.floor(x / s + 1e-9) * s : Math.max(1, Math.floor(x + 1e-9));
}

export function reserveFuer(fb: Feedback, e: Einstellungen): number {
  const r = PROGRESSION.reserve;
  if (fb === 'passend') return e.zielReserve === '2-3' ? r.passendSchonend : r.passend;
  return r[fb];
}

// Reserve für Kraftschätzung und Leistungsverlauf. Seit 03.12.2026 (Entscheidung) ist das Feedback ein Wunsch
// („Leichter“, „Passt“, „Steigern“) und keine Reserve mehr: Dann zählt die Reserve von „passend“.
export function reserveVon(p: Position, e: Einstellungen): number {
  return reserveFuer(p.wunsch ? 'passend' : feedbackVon(p), e);
}

export function zielReserve(e: Einstellungen): number {
  return e.zielReserve === '2-3' ? PROGRESSION.zielReserveSchonend : PROGRESSION.zielReserve;
}

export function ersterSatz(p: Position): number | undefined {
  const s = p.ergebnisse[0];
  return s ? (s.wdh ?? s.sek) : undefined;
}

// Letzter erledigter Satz; an ihm misst die Progression (Entscheidung 30.10.2026).
export function letzterSatz(p: Position): number | undefined {
  const s = p.ergebnisse.at(-1);
  return s ? (s.wdh ?? s.sek) : undefined;
}

// ---------- Messsatz (Entscheidungen 01.11.2026) ----------

// Reserve, bei der der letzte Satz endet: Grundübungen 2, Isolation, Bauch und Waden bis zur letzten
// sauberen Wiederholung (0); bei Ziel-Reserve „2 bis 3“ je eine mehr.
export function messReserve(e: Einstellungen, u: Uebung): number {
  const basis = MUSTER_ART[u.muster] === 'grund' ? MESSSATZ.reserveGrund : MESSSATZ.reserveIsolation;
  return basis + (e.zielReserve === '2-3' ? MESSSATZ.plusSchonend : 0);
}

// Letzter Satz, umgerechnet auf die Ziel-Reserve: Mit gemessener Reserve zählt, was mit Ziel-Reserve
// gegangen wäre (Wiederholungen + Reserve − Ziel-Reserve). Ohne Messung das Geschaffte.
export function letzterWirksam(e: Einstellungen, p: Position): number | undefined {
  const letzter = letzterSatz(p);
  if (letzter === undefined || p.reserve === undefined || p.ergebnisse.at(-1)?.sek !== undefined) return letzter;
  return letzter + p.reserve - zielReserve(e);
}

// Feedback aus dem Messsatz: Technik unsauber = „zu schwer“; „Noch 3 oder mehr“ (ab 3 Reserve) „zu leicht“; sonst „zu schwer“,
// wenn der letzte Satz mit Ziel-Reserve mehr als die Toleranz unter dem Ziel geblieben wäre, sonst „passend“.
export function feedbackAusMesssatz(e: Einstellungen, p: Position): Feedback {
  if (p.technikUnsauber) return 'schwer';
  if ((p.reserve ?? 0) >= MESSSATZ.leichtAbReserve) return 'leicht';
  const wirksam = letzterWirksam(e, p);
  return wirksam !== undefined && wirksam < p.zielWdh - PROGRESSION.letzterSatzToleranz ? 'schwer' : 'passend';
}

// Feedback der Übung; fehlt es, gilt „zu schwer“, wenn der letzte Satz mehr als die Toleranz (2 Wdh.,
// Halteübungen 10 Sek.) unter dem Ziel bleibt, sonst „passend“ (Entscheidung 30.10.2026).
export function feedbackVon(p: Position): Feedback {
  if (p.feedback) return p.feedback;
  const letzter = letzterSatz(p);
  const inSek = p.ergebnisse.at(-1)?.sek !== undefined;
  const toleranz = PROGRESSION.letzterSatzToleranz * (inSek ? PROGRESSION.sekProWdh : 1);
  return letzter !== undefined && letzter < p.zielWdh - toleranz ? 'schwer' : 'passend';
}

// Leistungswert einer Übung in einer Einheit. Last: Kraftschätzung, mit Messsatz aus ihm und seiner
// Reserve (Entscheidung 01.11.2026), sonst aus dem besten Satz mit der Reserve laut Bewertung. Sonst der
// erste Satz (Rekorde und Kurve im Training).
export function leistungswert(e: Einstellungen, u: Uebung, p: Position): number | undefined {
  if (p.ergebnisse.length === 0) return undefined;
  if (u.lasttyp !== 'Last') return ersterSatz(p);
  const letzter = p.ergebnisse.at(-1)!;
  const letzteLast = letzter.last ?? p.last;
  if (p.reserve !== undefined && letzteLast !== undefined && letzter.wdh !== undefined) {
    return e1rm(letzteLast, letzter.wdh, p.reserve + ermuedungVor(p));
  }
  const reserve = reserveVon(p, e);
  const werte = p.ergebnisse
    .map((s) => ((s.last ?? p.last) !== undefined && s.wdh !== undefined ? e1rm(s.last ?? p.last!, s.wdh, reserve) : undefined))
    .filter((w): w is number => w !== undefined);
  return werte.length > 0 ? Math.max(...werte) : undefined;
}

// Vorbelastete Übung (Entscheidung 02.11.2026) so umrechnen, als wäre sie ausgeruht gemacht worden: Ziel
// und jeder geschaffte Satz um die Senkung höher. So vergleichen Progression und Verlauf Gleiches mit Gleichem.
export function ausgeruht(p: Position): Position {
  const a = p.vorbelastet;
  if (!a) return p;
  const plus = (x: number) => (x > 0 ? x + a : x);
  const rest = { ...p };
  delete rest.vorbelastet;
  return {
    ...rest, zielWdh: p.zielWdh + a,
    ...(p.zielFolgesaetze !== undefined ? { zielFolgesaetze: p.zielFolgesaetze + a } : {}),
    ergebnisse: p.ergebnisse.map((s) => ({
      ...s, ...(s.wdh !== undefined ? { wdh: plus(s.wdh) } : {}), ...(s.sek !== undefined ? { sek: plus(s.sek) } : {}),
    })),
  };
}

// Gemeinsames Leistungsmaß für den Verlauf (Entscheidung 01.11.2026): Last = Kraftschätzung; Körpergewicht
// und Band = Teiler + Kapazität des letzten Satzes (Wiederholungen + Reserve; ohne Messung die Reserve
// laut Bewertung). So bedeutet 1 Wdh. bei jedem Lasttyp etwa gleich viel. Halteübungen: Sekunden des
// ersten Satzes.
export function kapazitaetswert(e: Einstellungen, u: Uebung, roh: Position): number | undefined {
  const p = ausgeruht(roh);
  if (p.ergebnisse.length === 0) return undefined;
  if (u.lasttyp === 'Last') return leistungswert(e, u, p);
  if (u.bereich.einheit === 'Sek.') return ersterSatz(p);
  const letzter = letzterSatz(p);
  if (letzter === undefined) return undefined;
  return PROGRESSION.e1rmTeiler + letzter + ermuedungVor(p) + (p.reserve ?? reserveVon(p, e));
}

// Der Messsatz ist der letzte, müdeste Satz: Je Satz davor geht 1 Wdh. verloren. Für die Kraftschätzung
// wird das wieder hinzugerechnet, damit sie die frische Kraft schätzt (wie die Regeln, die die Ermüdung
// beim Ziel für den letzten Satz wieder abziehen).
function ermuedungVor(p: Position): number {
  return PROGRESSION.ermuedungProSatz * Math.max(0, p.ergebnisse.length - 1);
}

export interface Sitzung { zeit: string; einheit: Einheit; position: Position }

// Bisherige Sitzungen einer Variante (ohne Zirkel und Max-Tests), älteste zuerst.
export function sitzungen(z: AppZustand, uebungId: string, bis?: string): Sitzung[] {
  const liste: Sitzung[] = [];
  for (const einheit of fertigeEinheiten(z)) {
    if (bis !== undefined && einheitZeit(einheit) >= bis) continue;
    for (const b of einheit.bloecke) {
      if (b.typ === 'zirkel') continue;
      for (const p of b.positionen) {
        if (p.uebungId === uebungId && !p.istMaxTest && p.ergebnisse.length > 0) liste.push({ zeit: einheitZeit(einheit), einheit, position: p });
      }
    }
  }
  return liste;
}

// ---------- Trainingspause ----------

export interface Pause { tage: number; rueckkehr: string }

// Letzte Pause von mehr als 7 Tagen vor einer Einheit; gilt höchstens 2 Wochen nach der Rückkehr.
export function trainingspause(z: AppZustand, jetzt: string): Pause | undefined {
  // Gezielte Ergänzung: Der Nutzer bleibt mit anderem Training in Form (Entscheidung 02.01.2027).
  if (istErgaenzung(z)) return undefined;
  const zeiten = [...fertigeEinheiten(z).map(einheitZeit).filter((t) => t < jetzt), jetzt];
  const gueltigStunden = TRAININGSPAUSE.wochenNachLangerPause * 7 * 24;
  for (let i = zeiten.length - 1; i > 0; i--) {
    const rueckkehr = zeiten[i]!;
    if (stundenZwischen(rueckkehr, jetzt) > gueltigStunden) return undefined;
    const tage = stundenZwischen(zeiten[i - 1]!, rueckkehr) / 24;
    if (tage > TRAININGSPAUSE.keineAnpassungBisTage) return { tage, rueckkehr };
  }
  return undefined;
}

// Wurde das Muster seit der Rückkehr schon trainiert?
export function seitRueckkehrTrainiert(z: AppZustand, muster: MusterId, rueckkehr: string, jetzt: string): boolean {
  return fertigeEinheiten(z).some((e) => einheitZeit(e) >= rueckkehr && einheitZeit(e) < jetzt
    && e.format !== 'zirkel'
    && e.bloecke.some((b) => b.positionen.some((p) => !p.istMaxTest && p.ergebnisse.length > 0 && uebungVon(z, p.uebungId)?.muster === muster)));
}

// ---------- Max-Tests ----------

export function letzterMaxTest(z: AppZustand, muster: MusterId) {
  return z.maxTests.filter((t) => t.muster === muster).sort((a, b) => (a.datum < b.datum ? -1 : 1)).at(-1);
}

// Fälliger Max-Test: frühestens 21 Tage (bei 1 bis 2 Einheiten 28 Tage) nach dem letzten Test des
// Musters, rotierend, mit derselben Übung wie zuletzt; ohne bisherigen Test sofort (Entscheidung).
export function faelligerMaxTest(z: AppZustand, jetzt: string, ort: Ort, prognose: number, erholungswoche: boolean,
  erlaubterMuskel: (m: Uebung['primaer'][number]) => boolean = () => true): { muster: MusterId; uebungId: string } | null {
  if (erholungswoche) return null;
  const e = einstellungenVon(z);
  const abstand = prognose <= MAXTEST.wenigeEinheitenBis ? MAXTEST.abstandTageWenigeEinheiten : MAXTEST.abstandTage;
  const faellig: { muster: MusterId; uebungId: string; datum: string; rang: number }[] = [];
  MAXTEST.rotation.forEach((muster, rang) => {
    const letzter = letzterMaxTest(z, muster);
    if (letzter && stundenZwischen(letzter.datum, jetzt) < abstand * 24) return;
    const uebungId = letzter?.uebungId ?? MAXTEST.uebungen[muster];
    const u = uebungId ? uebungVon(z, uebungId) : undefined;
    if (!u || !uebungErlaubt(e, ort, u, jetzt)) return; // am Ort nicht möglich: verschoben
    const beteiligt = [...u.primaer, ...u.sekundaer];
    if (!u.primaer.every(erlaubterMuskel)) return;
    if (!beteiligt.every((m) => istErholt(z.muskeln.find((x) => x.muskel === m), jetzt))) return;
    faellig.push({ muster, uebungId: u.id, datum: letzter?.datum ?? '', rang });
  });
  faellig.sort((a, b) => (a.datum !== b.datum ? (a.datum < b.datum ? -1 : 1) : a.rang - b.rang));
  const erster = faellig[0];
  return erster ? { muster: erster.muster, uebungId: erster.uebungId } : null;
}

// Nächstleichtere Variante desselben Musters am Ort (höchste kleinere Stufe). Seit 30.10.2026
// (Entscheidung) auch die andere Hauptvariante; bei gleicher Stufe gehen Varianten vor, die noch keine
// Hauptvariante sind, dann derselbe Lasttyp.
export function leichtereVariante(z: AppZustand, ort: Ort, u: Uebung, jetzt: string, haupt: string[]): Uebung | undefined {
  const e = einstellungenVon(z);
  const anderer = (v: Uebung) => Number(v.lasttyp !== u.lasttyp);
  const istHaupt = (v: Uebung) => Number(haupt.includes(v.id));
  return alleUebungen(z)
    .filter((v) => v.muster === u.muster && v.stufe < u.stufe && uebungErlaubt(e, ort, v, jetzt))
    .sort((a, b) => b.stufe - a.stufe || istHaupt(a) - istHaupt(b) || anderer(a) - anderer(b))[0];
}
