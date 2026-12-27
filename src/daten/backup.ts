// Backup als JSON-Datei: Export aller Tabellen, Prüfung und Import (ersetzt alle Daten).
import { z } from 'zod';
import { BACKUP } from '../konfiguration';
import type { Tabellen } from '../logik/typen';
import { db, EINSTELLUNGEN_SCHLUESSEL, ersetzeTabellen, leseTabellen, TABELLEN, type FitnessDb } from './db';
import { tabellenSchemas } from './schemas';
import { lokaleZeit } from './zeit';
import { tr } from '../sprache';

export interface BackupDatei {
  format: typeof BACKUP.format;
  schemaVersion: number;
  exportiertAm: string;
  daten: Tabellen;
}

export interface BackupZusammenfassung {
  exportiertAm: string;
  einheiten: number;
  von?: string;   // ältestes Erstelldatum einer Einheit
  bis?: string;   // jüngstes Erstelldatum einer Einheit
}

export type PruefErgebnis =
  | { ok: true; zusammenfassung: BackupZusammenfassung; daten: Tabellen }
  | { ok: false; fehler: string };

const TABELLEN_NAMEN: Record<keyof Tabellen, string> = {
  einstellungen: tr('Einstellungen', 'Settings'),
  orte: tr('Orte', 'Locations'),
  eigeneUebungen: tr('Eigene Übungen', 'Custom exercises'),
  eigeneUtensilien: tr('Eigene Utensilien', 'Custom items'),
  varianten: tr('Varianten', 'Variations'),
  muster: tr('Muster', 'Movement pattern'),
  muskeln: tr('Muskeln', 'Muscles'),
  wochen: tr('Wochen', 'Weeks'),
  zyklen: tr('Zyklen', 'Cycles'),
  einheiten: tr('Einheiten', 'Sessions'),
  zirkelErgebnisse: tr('Zirkel-Ergebnisse', 'Circuit results'),
  maxTests: tr('Max-Tests', 'Max tests'),
};

// Primärschlüssel je Tabelle, um doppelte Einträge vor dem Import zu erkennen.
const SCHLUESSEL: { [T in keyof Tabellen]: (e: Tabellen[T][number]) => string } = {
  einstellungen: () => String(EINSTELLUNGEN_SCHLUESSEL),
  orte: (e) => e.id,
  eigeneUebungen: (e) => e.id,
  eigeneUtensilien: (e) => e.id,
  varianten: (e) => e.uebungId,
  muster: (e) => e.muster,
  muskeln: (e) => e.muskel,
  wochen: (e) => e.id,
  zyklen: (e) => String(e.nr),
  einheiten: (e) => e.id,
  zirkelErgebnisse: (e) => [e.zirkelId, e.ortId, e.datum].join('|'),
  maxTests: (e) => e.id,
};

export const MELDUNG = {
  unlesbar: tr('Die Datei lässt sich nicht lesen. Wähle eine Backup-Datei der Fitness-App.', "The file can't be read. Choose a backup file from the fitness app."),
  falschesFormat: tr('Das ist keine Backup-Datei der Fitness-App.', 'This is not a backup file from the fitness app.'),
  neuereVersion: tr('Dieses Backup stammt aus einer neueren App-Version. Aktualisiere zuerst die App.', 'This backup comes from a newer version of the app. Update the app first.'),
  beschaedigt: (fundstelle: string) =>
    tr(`Die Backup-Datei ist beschädigt (${fundstelle}). Deine Daten bleiben unverändert.`, `The backup file is damaged (${fundstelle}). Your data is unchanged.`),
  speichern: tr('Das Backup ließ sich nicht speichern. Deine Daten bleiben unverändert.', "The backup couldn't be saved. Your data is unchanged."),
} as const;

export function backupDateiname(jetzt: string): string {
  return `fitness-backup-${jetzt.slice(0, 10)}.json`;
}

// Erstellt die Backup-Datei. Mit `merken` gilt das Backup sofort als gespeichert (letztesBackup);
// beim Teilen erst, wenn das Teilen geklappt hat (`merkeBackup`).
export async function exportiere(jetzt: string = lokaleZeit(), d: FitnessDb = db, merken = true): Promise<Blob> {
  const daten = await d.transaction('rw', TABELLEN.map((t) => d.table(t)), async () => {
    const einstellungen = await d.einstellungen.get(EINSTELLUNGEN_SCHLUESSEL);
    if (einstellungen && merken) {
      await d.einstellungen.put({ ...einstellungen, letztesBackup: jetzt }, EINSTELLUNGEN_SCHLUESSEL);
    }
    return leseTabellen(d);
  });
  const datei: BackupDatei = { format: BACKUP.format, schemaVersion: BACKUP.schemaVersion, exportiertAm: jetzt, daten };
  return new Blob([JSON.stringify(datei, null, 2)], { type: 'application/json' });
}

export async function merkeBackup(jetzt: string, d: FitnessDb = db): Promise<void> {
  await d.transaction('rw', d.einstellungen, async () => {
    const einstellungen = await d.einstellungen.get(EINSTELLUNGEN_SCHLUESSEL);
    if (einstellungen) await d.einstellungen.put({ ...einstellungen, letztesBackup: jetzt }, EINSTELLUNGEN_SCHLUESSEL);
  });
}

function fundstelle(tabelle: keyof Tabellen, index?: number): string {
  return index === undefined ? tr(`${TABELLEN_NAMEN[tabelle]} fehlt`, `${TABELLEN_NAMEN[tabelle]} missing`) : tr(`${TABELLEN_NAMEN[tabelle]}, Eintrag ${index + 1}`, `${TABELLEN_NAMEN[tabelle]}, entry ${index + 1}`);
}

export function pruefeBackupInhalt(roh: unknown): PruefErgebnis {
  const kopf = z.object({ format: z.literal(BACKUP.format) }).safeParse(roh);
  if (!kopf.success) return { ok: false, fehler: MELDUNG.falschesFormat };

  const datei = roh as Record<string, unknown>;
  const version = datei.schemaVersion;
  if (typeof version === 'number' && Number.isInteger(version) && version > BACKUP.schemaVersion) {
    return { ok: false, fehler: MELDUNG.neuereVersion };
  }
  if (version !== BACKUP.schemaVersion) return { ok: false, fehler: MELDUNG.beschaedigt(tr('Versionsangabe', 'version')) };
  if (typeof datei.exportiertAm !== 'string') return { ok: false, fehler: MELDUNG.beschaedigt(tr('Exportdatum', 'export date')) };
  const rohDaten = datei.daten;
  if (typeof rohDaten !== 'object' || rohDaten === null) return { ok: false, fehler: MELDUNG.beschaedigt(tr('Daten fehlen', 'data missing')) };

  const daten: Partial<Record<keyof Tabellen, unknown[]>> = {};
  for (const t of TABELLEN) {
    const eintraege = (rohDaten as Record<string, unknown>)[t];
    if (!Array.isArray(eintraege)) return { ok: false, fehler: MELDUNG.beschaedigt(fundstelle(t)) };
    if (t === 'einstellungen' && eintraege.length > 1) {
      return { ok: false, fehler: MELDUNG.beschaedigt(fundstelle(t, 1)) };
    }
    const schema = tabellenSchemas[t];
    const schluessel = SCHLUESSEL[t] as (e: unknown) => string;
    const gesehen = new Set<string>();
    const geprueft: unknown[] = [];
    for (const [i, eintrag] of eintraege.entries()) {
      const ergebnis = schema.safeParse(eintrag);
      if (!ergebnis.success) return { ok: false, fehler: MELDUNG.beschaedigt(fundstelle(t, i)) };
      const s = schluessel(ergebnis.data);
      if (gesehen.has(s)) return { ok: false, fehler: MELDUNG.beschaedigt(fundstelle(t, i)) };
      gesehen.add(s);
      geprueft.push(ergebnis.data);
    }
    daten[t] = geprueft;
  }

  const tabellen = daten as unknown as Tabellen;
  const erstellt = tabellen.einheiten.map((e) => e.erstelltAm).sort();
  return {
    ok: true,
    daten: tabellen,
    zusammenfassung: {
      exportiertAm: datei.exportiertAm,
      einheiten: erstellt.length,
      von: erstellt[0],
      bis: erstellt[erstellt.length - 1],
    },
  };
}

export async function pruefeBackup(datei: Blob): Promise<PruefErgebnis> {
  let roh: unknown;
  try {
    roh = JSON.parse(await datei.text());
  } catch {
    return { ok: false, fehler: MELDUNG.unlesbar };
  }
  return pruefeBackupInhalt(roh);
}

export async function importiere(
  datei: Blob, d: FitnessDb = db,
): Promise<{ ok: true } | { ok: false; fehler: string }> {
  const pruefung = await pruefeBackup(datei);
  if (!pruefung.ok) return pruefung;
  try {
    await ersetzeTabellen(pruefung.daten, d);
  } catch {
    return { ok: false, fehler: MELDUNG.speichern };
  }
  return { ok: true };
}
