// Lädt und prüft den mitgelieferten Katalog (docs/katalog.json, wird beim Build eingebunden).
import katalogDatei from '../../docs/katalog.json';
import englisch from '../../docs/katalog_en.json';
import type { KatalogDatei } from '../logik/typen';
import { SPRACHE } from '../sprache';
import { katalogSchema } from './schemas';

export function pruefeKatalog(roh: unknown): KatalogDatei {
  const ergebnis = katalogSchema.safeParse(roh);
  if (!ergebnis.success) {
    const fehler = ergebnis.error.issues[0];
    throw new Error(`Katalog ungültig bei ${fehler?.path.join('.') ?? '?'}: ${fehler?.message ?? ''}`);
  }
  const katalog = ergebnis.data;
  const probleme: string[] = [];

  const doppelt = (ids: string[]) => ids.filter((id, i) => ids.indexOf(id) !== i);
  for (const id of doppelt(katalog.utensilien.map((u) => u.id))) probleme.push(`Utensil ${id} doppelt`);
  for (const id of doppelt(katalog.uebungen.map((u) => u.id))) probleme.push(`Übung ${id} doppelt`);
  for (const id of doppelt(katalog.zirkel.map((z) => z.id))) probleme.push(`Zirkel ${id} doppelt`);

  const utensilIds = new Set(katalog.utensilien.map((u) => u.id));
  for (const u of katalog.uebungen) {
    for (const id of u.equipment.flat()) {
      if (!utensilIds.has(id)) probleme.push(`Übung ${u.id}: Utensil ${id} unbekannt`);
    }
    if (u.anzahlGewichte !== undefined && u.lasttyp !== 'Last') {
      probleme.push(`Übung ${u.id}: anzahlGewichte nur bei Lasttyp Last`);
    }
    if (u.herkunft !== 'katalog') probleme.push(`Übung ${u.id}: Herkunft muss „katalog“ sein`);
  }

  const uebungIds = new Set(katalog.uebungen.map((u) => u.id));
  for (const [name, a] of Object.entries(katalog.aufwaermen.anleitungen ?? {})) {
    if (a.uebungId !== undefined && !uebungIds.has(a.uebungId)) probleme.push(`Aufwärmen ${name}: Übung ${a.uebungId} unbekannt`);
  }

  if (probleme.length > 0) throw new Error(`Katalog ungültig: ${probleme.join('; ')}`);
  return katalog;
}

// Englische Texte über den deutschen Katalog legen. IDs, Hinweise der Zirkel und Aufwärmzeilen bleiben, weil die
// Planung damit rechnet; die Aufwärmzeilen übersetzt erst die Anzeige (`aufwaermText`).
export function aufEnglisch(k: KatalogDatei): KatalogDatei {
  const uebungen: Record<string, { name?: string; anleitung: string[] }> = englisch.uebungen;
  const utensilien: Record<string, string> = englisch.utensilien;
  const zirkel: Record<string, string> = englisch.zirkel;
  const aufwaermen: Record<string, string[]> = englisch.aufwaermen;
  return {
    ...k,
    uebungen: k.uebungen.map((u) => ({ ...u, ...uebungen[u.id] })),
    utensilien: k.utensilien.map((u) => ({ ...u, name: utensilien[u.id] ?? u.name })),
    zirkel: k.zirkel.map((x) => ({ ...x, name: zirkel[x.id] ?? x.name })),
    aufwaermen: {
      ...k.aufwaermen,
      anleitungen: Object.fromEntries(Object.entries(k.aufwaermen.anleitungen ?? {})
        .map(([name, a]) => [name, aufwaermen[name] ? { ...a, anleitung: aufwaermen[name] } : a])),
    },
  };
}

const deutsch = pruefeKatalog(katalogDatei);
export const KATALOG: KatalogDatei = SPRACHE === 'en' ? aufEnglisch(deutsch) : deutsch;
