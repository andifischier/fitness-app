// Fortschritt (Mockup 8) mit Unterreitern Übersicht und Verlauf: Sätze pro Muskel (diese Woche von
// Ziel und die letzten 6 Wochen mit Entlastungswochen in einer Karte, Entscheidungen 21.10.2026),
// Max-Test-Verlauf je Muster, Zirkel-Bestzeiten; Verlauf aller Einheiten mit Detailansicht.
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { loescheBeendeteEinheit } from '../../daten/speichern';
import { lokaleZeit } from '../../daten/zeit';
import {
  achse, dauerSek, maxTestReihen, saetzeVon, verlauf, verlaufUebungen, wochenvolumen, zieleDieseWoche, zirkelBestzeiten,
  type MaxTestReihe, type Wochenvolumen,
} from '../../logik/fortschritt';
import { kannLoeschen } from '../../logik/loeschen';
import { MUSKELN, type AppZustand, type Einheit, type Muskel } from '../../logik/typen';
import { einheitZeit, istErgaenzung, uebungVon } from '../../logik/verlauf';
import { zirkelName } from '../../logik/workouts';
import { Chip, Hinweis, Karte, Knopf, Laedt, Seite } from '../../ui/bausteine';
import { Icon } from '../../ui/Icon';
import {
  ANZEIGE_BEREICHE, type Bereich, datumLang, datumText, einheitName, entlastungText, FEEDBACK_NAMEN, kwText, monatKurz, saetzeText,
  saetzeZeile, seitStartText, zeitText,
} from '../../ui/texte';
import { useZustand } from '../../ui/useZustand';
import { tr } from '../../sprache';

const LEER = tr('Nach deiner ersten Einheit siehst du hier deinen Fortschritt.', "After your first session you'll see your progress here.");

function Unterreiter({ aktiv }: { aktiv: 'uebersicht' | 'verlauf' }) {
  const reiter = (id: 'uebersicht' | 'verlauf', zu: string, text: string) => (
    <Link to={zu} replace aria-current={aktiv === id ? 'true' : undefined}
      className={`flex min-h-touch flex-1 items-center justify-center rounded-xl text-gross ${
        aktiv === id ? 'bg-flaeche font-bold text-text shadow-sm' : 'font-semibold text-gedaempft'}`}>
      {text}
    </Link>
  );
  return (
    <nav aria-label={tr('Unterreiter', 'Sub-tabs')} className="flex gap-1 rounded-karte bg-linie p-1">
      {reiter('uebersicht', '/fortschritt', tr('Übersicht', 'Overview'))}
      {reiter('verlauf', '/fortschritt/verlauf', tr('Verlauf', 'History'))}
    </nav>
  );
}

// ---------- Übersicht ----------

// Sätze pro Muskel (Entscheidung 21.10.2026: „Diese Woche“ und „Sätze pro Woche“ zusammengelegt): je
// Muskel diese Woche erledigt von Ziel, darunter die letzten 6 Wochen; alle Balken am Ziel gemessen.
function SaetzeProMuskel({ z, jetzt, volumen }: { z: AppZustand; jetzt: string; volumen: Wochenvolumen | null }) {
  const ziele = useMemo(() => volumen?.ziele ?? zieleDieseWoche(z, jetzt), [z, jetzt, volumen]);
  const wochen = volumen?.wochen ?? [];
  const dieseWoche = wochen.find((w) => w.aktuell);
  // Gezielte Ergänzung (Entscheidung 02.01.2027): alle Muskeln ohne Ziel, gemessen am höchsten Wert der Wochen.
  const gezielt = istErgaenzung(z);
  const muskeln = gezielt ? MUSKELN : volumen?.muskeln ?? MUSKELN.filter((m) => ziele[m] > 0);
  // Beinmuskeln zusammen als „Beine“ (Entscheidung 23.11.2026)
  const bereiche = ANZEIGE_BEREICHE.filter((b) => b.muskeln.some((m) => muskeln.includes(m)));
  // Mehrere Muskeln: Schnitt je Muskel, damit die Zahl zu den übrigen Zeilen passt (Annahme 23.11.2026).
  const summe = (werte: Record<Muskel, number> | undefined, b: Bereich) => {
    const drin = b.muskeln.filter((m) => muskeln.includes(m));
    return drin.length === 0 ? 0 : Math.round((drin.reduce((s, m) => s + (werte?.[m] ?? 0), 0) / drin.length) * 2) / 2;
  };
  const verlauf = wochen.length > 1;               // eine Woche allein zeigt schon der obere Balken
  const spalten = { gridTemplateColumns: `repeat(${wochen.length}, minmax(0, 1fr))` };
  const entlastungen = gezielt ? [] : wochen.filter((w) => w.entlastung);
  const hoechster = Math.max(1, ...wochen.flatMap((w) => bereiche.map((b) => summe(w.erledigt, b))));
  return (
    <Karte titel={tr('Sätze pro Muskel', 'Sets per muscle')} hinweis={gezielt ? tr('Diese Woche in dieser App, darunter die letzten Wochen. Anderes Training ist nicht enthalten.', 'This week in this app, with the last few weeks below. Other training is not included.') : verlauf ? tr('Diese Woche erledigt von Ziel, darunter die letzten Wochen.', 'Done this week out of target, with the last few weeks below.') : tr('Diese Woche erledigt von Ziel.', 'Done this week out of target.')}>
      <ul>
        {bereiche.map((b) => {
          const ziel = summe(ziele, b);
          const ist = summe(dieseWoche?.erledigt, b);
          const massstab = gezielt ? hoechster : Math.max(ziel, 1);
          return (
            <li key={b.name} className="border-b border-linie py-3 first:pt-0 last:border-b-0 last:pb-0">
              <div className="flex items-center gap-4">
                <span className="w-32 shrink-0 text-basis font-semibold">{b.name}</span>
                <span className="h-2 flex-1 rounded-full bg-linie">
                  <span className="block h-2 rounded-full bg-akzent" style={{ width: `${Math.min(100, (ist / massstab) * 100)}%` }} />
                </span>
                <span className="w-12 text-right text-basis text-gedaempft">{saetzeText(ist)}{gezielt ? '' : `/${ziel}`}</span>
              </div>
              {verlauf && (
                <div className="mt-2 grid items-end gap-2" style={spalten}>
                  {wochen.map((w) => {
                    const wert = summe(w.erledigt, b);
                    return (
                      <div key={w.woche} className="flex flex-col items-center gap-1">
                        <div className="flex h-8 w-full items-end" aria-hidden="true">
                          <div className={`w-full rounded-md ${wert <= 0 ? 'bg-linie' : w.aktuell ? 'bg-akzent' : 'bg-akzent/55'}`}
                            style={{ height: wert <= 0 ? 3 : `${Math.max(8, Math.min(100, (wert / massstab) * 100))}%` }} />
                        </div>
                        <span className={`text-klein ${w.aktuell ? 'font-bold text-text' : 'text-gedaempft'}`}
                          aria-label={tr(`${kwText(w.woche)}: ${saetzeText(wert)} Sätze`, `${kwText(w.woche)}: ${saetzeText(wert)} sets`)}>
                          {saetzeText(wert)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {verlauf && (
        <div className="mt-1 grid gap-2 border-t border-linie pt-2" style={spalten} aria-hidden="true">
          {wochen.map((w) => (
            <span key={w.woche} className={`text-center text-klein ${w.aktuell ? 'font-bold text-text' : 'text-gedaempft'}`}>
              {kwText(w.woche)}
            </span>
          ))}
        </div>
      )}
      {entlastungen.length > 0 && (
        <div className="mt-3 flex flex-col gap-1">
          {entlastungen.map((w) => (
            <p key={w.woche} className="text-basis text-gedaempft">{entlastungText(w.woche, w.einheiten, w.erholungswoche)}</p>
          ))}
        </div>
      )}
    </Karte>
  );
}

export function FortschrittSeite() {
  const z = useZustand();
  const [jetzt] = useState(lokaleZeit);
  return (
    <Seite titel={tr('Fortschritt', 'Progress')}>
      <Unterreiter aktiv="uebersicht" />
      {!z ? <Hinweis>{tr('Lädt …', 'Loading …')}</Hinweis> : <Uebersicht z={z} jetzt={jetzt} />}
    </Seite>
  );
}

function Uebersicht({ z, jetzt }: { z: AppZustand; jetzt: string }) {
  const daten = useMemo(() => ({
    reihen: maxTestReihen(z), volumen: wochenvolumen(z, jetzt), zirkel: zirkelBestzeiten(z), einheiten: verlauf(z).length,
  }), [z, jetzt]);
  const { reihen, volumen, zirkel, einheiten } = daten;
  if (einheiten === 0 && reihen.length === 0) {
    return <>{z.orte.length > 0 && <SaetzeProMuskel z={z} jetzt={jetzt} volumen={volumen} />}<p className="text-basis text-gedaempft">{LEER}</p></>;
  }
  return (
    <>
      {(z.orte.length > 0 || volumen) && <SaetzeProMuskel z={z} jetzt={jetzt} volumen={volumen} />}
      {reihen.length > 0 && <MaxTests z={z} reihen={reihen} />}
      {zirkel.length > 0 && (
        <Karte titel={tr('Zirkel-Bestzeiten', 'Best circuit times')}>
          <ul>
            {zirkel.map((b) => (
              <li key={`${b.zirkelId}|${b.ortId}|${b.varianten.join()}`}
                className="flex items-center justify-between gap-4 border-b border-linie py-3 first:pt-0 last:border-b-0 last:pb-0">
                <span className="min-w-0">
                  <span className="block text-basis font-semibold">{zirkelName(z, b.zirkelId) ?? tr('Eigener Zirkel', 'Custom circuit')}</span>
                  <span className="block text-hinweis text-gedaempft">
                    {z.orte.find((o) => o.id === b.ortId)?.name ?? tr('Gelöschter Ort', 'Deleted location')} · {datumText(b.datum)}
                  </span>
                  {b.abweichend.length > 0 && (
                    <span className="block text-hinweis text-gedaempft">
                      {tr('mit', 'with')} {b.abweichend.map((id) => uebungVon(z, id)?.name ?? id).join(', ')}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-gross font-bold">{zeitText(b.zeitSek)}</span>
              </li>
            ))}
          </ul>
        </Karte>
      )}
    </>
  );
}

function MaxTests({ z, reihen }: { z: AppZustand; reihen: MaxTestReihe[] }) {
  const [wahl, setWahl] = useState(0);
  const reihe = reihen[Math.min(wahl, reihen.length - 1)]!;
  const name = (r: MaxTestReihe) => uebungVon(z, r.uebungId)?.name ?? r.uebungId;
  return (
    <section className="rounded-karte border border-rand bg-flaeche p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-gross font-bold">{tr('Max-Test', 'Max test')} {name(reihe)}</h2>
        {reihe.punkte.length > 1 && (
          <span className={`shrink-0 text-basis font-bold ${reihe.seitStart >= 0 ? 'text-akzent' : 'text-gedaempft'}`}>
            {seitStartText(reihe.seitStart, reihe.einheit)}
          </span>
        )}
      </div>
      {reihen.length > 1 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {reihen.map((r, i) => (
            <Chip key={`${r.muster}|${r.uebungId}`} aktiv={r === reihe} onClick={() => setWahl(i)}>{name(r)}</Chip>
          ))}
        </div>
      )}
      <Verlaufslinie reihe={reihe} />
    </section>
  );
}

// Liniendiagramm als Inline-SVG: Punkte gleichmäßig verteilt, Monate darunter, letzter Wert beschriftet.
function Verlaufslinie({ reihe }: { reihe: MaxTestReihe }) {
  const B = 320, H = 190, links = 34, rechts = 14, oben = 26, unten = 30;
  const werte = reihe.punkte.map((p) => p.wert);
  const { min, max, linien } = achse(werte);
  const n = reihe.punkte.length;
  const x = (i: number) => (n === 1 ? (links + B - rechts) / 2 : links + 14 + (i * (B - rechts - links - 28)) / (n - 1));
  const y = (w: number) => oben + ((max - w) * (H - oben - unten)) / (max - min);
  const einheit = reihe.einheit === 'Sek.' ? tr(' Sek.', ' sec') : tr(' Wdh.', ' reps');
  const beschreibung = reihe.punkte.map((p) => `${datumText(p.datum)}: ${p.wert}${einheit}`).join(', ');
  const letzter = reihe.punkte.at(-1)!;
  return (
    <svg viewBox={`0 0 ${B} ${H}`} className="mt-4 w-full" role="img" aria-label={beschreibung}>
      {linien.map((w) => (
        <g key={w}>
          <line x1={links} x2={B - rechts / 2} y1={y(w)} y2={y(w)} stroke="var(--color-linie)" strokeWidth="1.5" />
          <text x={links - 8} y={y(w) + 4} textAnchor="end" fontSize="12" fill="var(--color-gedaempft)">{w}</text>
        </g>
      ))}
      {n > 1 && (
        <polyline fill="none" stroke="var(--color-akzent)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"
          points={reihe.punkte.map((p, i) => `${x(i)},${y(p.wert)}`).join(' ')} />
      )}
      {reihe.punkte.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(p.wert)} r={i === n - 1 ? 6 : 4.5} fill="var(--color-akzent)" />
      ))}
      <text x={x(n - 1)} y={y(letzter.wert) - 12} textAnchor="middle" fontSize="14" fontWeight="800" fill="var(--color-text)">
        {letzter.wert}
      </text>
      {reihe.punkte.map((p, i) => (
        <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="12" fill="var(--color-gedaempft)">{monatKurz(p.datum)}</text>
      ))}
    </svg>
  );
}

// ---------- Verlauf ----------

const minutenText = (e: Einheit) => {
  const sek = dauerSek(e);
  return sek === undefined ? undefined : tr(`${Math.max(1, Math.round(sek / 60))} Min`, `${Math.max(1, Math.round(sek / 60))} min`);
};

export function VerlaufSeite() {
  const z = useZustand();
  const liste = useMemo(() => (z ? verlauf(z) : []), [z]);
  return (
    <Seite titel={tr('Fortschritt', 'Progress')}>
      <Unterreiter aktiv="verlauf" />
      {!z ? <Hinweis>{tr('Lädt …', 'Loading …')}</Hinweis> : liste.length === 0 ? <p className="text-basis text-gedaempft">{LEER}</p> : (
        <ul className="rounded-karte border border-rand bg-flaeche px-5">
          {liste.map((e) => (
            <li key={e.id} className="border-b border-linie last:border-b-0">
              <Link to={`/fortschritt/einheit/${e.id}`} className="flex min-h-[64px] items-center gap-3 py-3">
                <span className="flex-1">
                  <span className="block text-gross font-semibold">{einheitName(z, e)}</span>
                  <span className="block text-hinweis text-gedaempft">
                    {[datumLang(einheitZeit(e)), minutenText(e), `${saetzeVon(e)} ${saetzeVon(e) === 1 ? tr('Satz', 'set') : tr('Sätze', 'sets')}`,
                      e.status === 'abgebrochen' ? tr('vorzeitig beendet', 'ended early') : undefined].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="text-gedaempft"><Icon name="weiter" groesse={20} /></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Seite>
  );
}

function Angabe({ titel, wert }: { titel: string; wert: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-linie py-2 last:border-b-0">
      <span className="text-hinweis text-gedaempft">{titel}</span>
      <span className="text-right text-basis">{wert}</span>
    </div>
  );
}

// Eine Einheit: Datum, Ort, Dauer, alle Übungen mit Sätzen, Last und Feedback, Gesamtanstrengung, Notiz;
// unten „Einheit löschen“ mit Rückfrage (Entscheidung 29.10.2026, nicht beim Testtag).
export function EinheitSeite() {
  const z = useZustand();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [loeschen, setLoeschen] = useState(false);
  const [fehler, setFehler] = useState(false);
  if (!z) return <Laedt />;
  const e = verlauf(z).find((x) => x.id === id);
  if (!e) {
    return <Seite titel={tr('Einheit', 'Session')} zurueck="/fortschritt/verlauf"><Hinweis>{tr('Diese Einheit gibt es nicht.', "This session doesn't exist.")}</Hinweis></Seite>;
  }
  const ort = z.orte.find((o) => o.id === e.ortId);
  const dauer = minutenText(e);
  const uebungen = verlaufUebungen(e);
  const entfernen = async () => {
    try {
      if (!(await loescheBeendeteEinheit(e.id))) throw new Error('nicht gelöscht');
      navigate('/fortschritt/verlauf', { replace: true });
    } catch {
      setFehler(true);
    }
  };
  return (
    <Seite titel={einheitName(z, e)} zurueck="/fortschritt/verlauf">
      <Karte>
        <Angabe titel={tr('Datum', 'Date')} wert={`${datumLang(einheitZeit(e))} ${einheitZeit(e).slice(0, 4)}`} />
        <Angabe titel={tr('Ort', 'Location')} wert={ort?.name ?? tr('Gelöschter Ort', 'Deleted location')} />
        {e.format === 'zirkel' && dauerSek(e) !== undefined
          ? <Angabe titel={tr('Zeit', 'Time')} wert={zeitText(dauerSek(e)!)} />
          : dauer && <Angabe titel={tr('Dauer', 'Duration')} wert={dauer} />}
        <Angabe titel={tr('Sätze', 'Sets')} wert={String(saetzeVon(e))} />
        {e.gesamtbewertung !== undefined && <Angabe titel={tr('Gesamtanstrengung', 'Overall effort')} wert={tr(`${e.gesamtbewertung} von 5`, `${e.gesamtbewertung} of 5`)} />}
        {e.status === 'abgebrochen' && <Angabe titel="Status" wert={tr('vorzeitig beendet', 'ended early')} />}
      </Karte>
      {uebungen.length > 0 && (
        <ul className="rounded-karte border border-rand bg-flaeche px-5">
          {uebungen.map(({ position: p, feedback }, i) => {
            const u = uebungVon(z, p.uebungId);
            return (
              <li key={i} className="border-b border-linie py-3 last:border-b-0">
                <span className="block text-basis font-semibold">{p.istMaxTest ? tr('Max-Test: ', 'Max test: ') : ''}{u?.name ?? p.uebungId}</span>
                {u && <span className="block text-basis">{saetzeZeile(u, p)}</span>}
                {feedback && <span className="block text-hinweis text-gedaempft">Feedback: {FEEDBACK_NAMEN[feedback]}</span>}
              </li>
            );
          })}
        </ul>
      )}
      {e.notiz && <Karte titel={tr('Notiz', 'Note')}><p className="whitespace-pre-wrap text-basis">{e.notiz}</p></Karte>}
      {kannLoeschen(e) && (loeschen ? (
        <Karte titel={tr('Einheit löschen?', 'Delete session?')} hinweis={tr('Sie verschwindet aus Verlauf und Wochenzählung. Ziel und Gewicht der Übungen gehen auf den Stand davor zurück, wenn du sie seitdem nicht wieder trainiert hast.', 'It disappears from your history and weekly count. Target and weight of the exercises go back to where they were before, unless you have trained them again since.')}>
          {fehler && <p role="alert" className="mb-3 font-semibold">{tr('Löschen hat nicht geklappt. Bitte versuche es noch einmal.', "Deleting didn't work. Please try again.")}</p>}
          <div className="grid grid-cols-2 gap-3">
            <Knopf art="sekundaer" onClick={() => setLoeschen(false)}>{tr('Abbrechen', 'Cancel')}</Knopf>
            <Knopf onClick={() => void entfernen()}>{tr('Löschen', 'Delete')}</Knopf>
          </div>
        </Karte>
      ) : <Knopf art="schlicht" onClick={() => setLoeschen(true)}>{tr('Einheit löschen', 'Delete session')}</Knopf>)}
    </Seite>
  );
}
