// Vor dem Start (Mockup 2): Trainingstage der Woche (nur, solange keine gewählt sind, mit Angebot
// einer Erholungswoche; Entscheidung 21.10.2026), eine Zeile mit Ort, Kombi oder Klassisch (Standard
// Kombi) und „Morgen wieder?“, die „Ändern“ aufklappt (Entscheidung 21.10.2026), dazu die Muskeln für
// heute (Vorschlag vorausgewählt, nicht erholte markiert) und die Dauer mit −/+ (Entscheidung 31.10.2026,
// ersetzt „15 Min länger?“), und „Einheit erstellen“; darunter „Stattdessen Zirkel“ mit der Liste der Zirkel und „Eigenes Workout“
// mit der Liste der eigenen Workouts (Entscheidung 21.10.2026). Alles ist vorausgefüllt.
import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { speichereErgaenzung, speichereNeueEinheit } from '../../daten/speichern';
import { lokaleZeit } from '../../daten/zeit';
import { maxOffeneTage, vorschlagTage } from '../../logik/ausblick';
import { isoWoche, wochentag } from '../../logik/datum';
import { zirkelBestzeit } from '../../logik/heute';
import { erstelleEinheit, muskelVorschlag, startfragen, workoutEinheit, type EinheitEingabe } from '../../logik/planung';
import { erholungswocheAngebot, type ErholungswocheGrund } from '../../logik/progression';
import { PROFIL } from '../../konfiguration';
import { MUSKELN, type AppZustand, type EigenesWorkout, type Muskel } from '../../logik/typen';
import { workoutAmOrt, workoutBestzeit, workoutsVon } from '../../logik/workouts';
import { Auswahl, Chip, Fehler, Hinweis, Karte, Knopf, Laedt, Stepper, TageWahl } from '../../ui/bausteine';
import { Icon } from '../../ui/Icon';
import { ANZEIGE_BEREICHE, zeitText } from '../../ui/texte';
import { istErgaenzung } from '../../logik/verlauf';
import { workoutText } from '../workouts/Workouts';
import { useZustand } from '../../ui/useZustand';
import { tr } from '../../sprache';

export function StartSeite() {
  const [params] = useSearchParams();
  const z = useZustand();
  const [jetzt] = useState(lokaleZeit);
  if (!z) return <Laedt />;
  if (istErgaenzung(z) && params.get('workout') !== '1') return <Navigate to="/" replace />;
  return <Formular z={z} jetzt={jetzt} />;
}

const GRUND_TEXT: Record<ErholungswocheGrund, string> = {
  leistung: tr('Deine Leistung ist zuletzt bei mehreren Übungen gesunken.', 'Your performance has recently dropped in several exercises.'),
  zehnWochen: tr('Du trainierst seit 10 Wochen ohne leichtere Woche.', 'You have been training for 10 weeks without a lighter week.'),
};

const JA_NEIN = [{ wert: 'ja', text: tr('Ja', 'Yes') }, { wert: 'nein', text: tr('Nein', 'No') }] as const;
const jaNein = (an: boolean) => (an ? 'ja' : 'nein');
const ARTEN = [{ wert: 'kombi', text: tr('Kombi', 'Combo') }, { wert: 'klassisch', text: tr('Klassisch', 'Classic') }] as const;

function Formular({ z, jetzt }: { z: AppZustand; jetzt: string }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // Startwerte einmal beim Öffnen; spätere Änderungen der Daten setzen die Auswahl nicht zurück.
  // In der gezielten Ergänzung gibt es hier nur die eigenen Workouts, ohne Wochenfragen (Entscheidung 02.01.2027).
  const gezielt = istErgaenzung(z);
  const [start] = useState(() => {
    const fragen = startfragen(z, jetzt);
    return gezielt ? { fragen: { ...fragen, prognoseAbfragen: false }, angebot: null }
      : { fragen, angebot: erholungswocheAngebot(z, jetzt) };
  });
  const { fragen, angebot } = start;
  const heute = wochentag(jetzt);
  const erledigt = z.wochen.find((w) => w.id === isoWoche(jetzt))?.einheiten ?? 0;
  // Heute ist immer dabei; die Prognose folgt aus erledigten Einheiten, heute und den späteren Tagen.
  const [tage, setTage] = useState(() => [...new Set([heute, ...vorschlagTage(z, jetzt)])].sort((a, b) => a - b));
  const prognose = fragen.prognoseAbfragen ? erledigt + tage.filter((t) => t >= heute).length : fragen.prognoseVorschlag;
  const [erholung, setErholung] = useState(angebot !== null);
  const [ortId, setOrtId] = useState(fragen.ortId);
  const [morgenWieder, setMorgenWieder] = useState(fragen.prognoseAbfragen ? tage.includes(heute + 1) : fragen.morgenWiederVorschlag);
  // Muskeln und Dauer folgen dem Vorschlag, bis der Nutzer sie ändert (Entscheidung 31.10.2026).
  const [muskeln, setMuskeln] = useState<Muskel[] | null>(null);
  const [dauer, setDauer] = useState<number | null>(null);
  const [art, setArt] = useState<'kombi' | 'klassisch'>('kombi');   // Standard Kombi (Entscheidung 21.10.2026)
  const [modus, setModus] = useState<'kraft' | 'zirkel' | 'workout'>(() =>
    params.get('workout') === '1' ? 'workout'
      : (fragen.zirkelVorschlag || params.get('zirkel') === '1') && angebot === null ? 'zirkel' : 'kraft');
  const zirkelModus = modus === 'zirkel';
  const setZirkelModus = (an: boolean) => setModus(an ? 'zirkel' : 'kraft');
  const workouts = workoutsVon(z);
  const [fehler, setFehler] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  const [details, setDetails] = useState(false);
  const mitZirkel = !(angebot !== null && erholung);
  // Ist die Woche schon gespeichert, fragt die App nur wegen der Pacing-Korrektur erneut.
  const nachPause = z.wochen.some((w) => w.id === isoWoche(jetzt));

  const bestzeiten = useMemo(
    () => new Map(z.katalog.zirkel.map((x) => [x.id, zirkelBestzeit(z, x.id, ortId, jetzt)])),
    [z, ortId, jetzt],
  );
  // Dauer wie in der Vorschau, inklusive Aufwärmen (Entscheidung 30.10.2026)
  const zirkelDauer = useMemo(
    () => new Map(z.katalog.zirkel.map((x) => [x.id, erstelleEinheit(z, {
      jetzt, ortId, prognose: 1, morgenWieder: false, laenger: false, zirkelId: x.id,
    }).geschaetzteDauerMin])),
    [z, ortId, jetzt],
  );

  // Vorschlag der Muskeln und Dauer zu den aktuellen Angaben; die Planung ist rein und schnell genug,
  // um bei jeder Änderung neu zu rechnen.
  const basis: EinheitEingabe = {
    jetzt, ortId, prognose, morgenWieder, laenger: false, klassisch: art === 'klassisch',
    ...(angebot !== null ? { erholungswoche: erholung } : {}),
  };
  const vorschlag = useMemo(() => muskelVorschlag(z, basis),
    [z, jetzt, ortId, prognose, morgenWieder, art, erholung]);
  const gewaehlt = muskeln ?? vorschlag.gewaehlt;
  const mitMuskeln = muskeln !== null ? { muskeln } : {};
  const vorschlagDauer = useMemo(() => erstelleEinheit(z, { ...basis, ...mitMuskeln }).geschaetzteDauerMin,
    [z, jetzt, ortId, prognose, morgenWieder, art, erholung, muskeln]);
  const geplantDauer = useMemo(() => (dauer === null ? vorschlagDauer
    : erstelleEinheit(z, { ...basis, ...mitMuskeln, dauerMin: dauer }).geschaetzteDauerMin),
  [z, jetzt, ortId, prognose, morgenWieder, art, erholung, muskeln, dauer, vorschlagDauer]);
  const { min: dauerMin, max: dauerMax, schritt: dauerSchritt } = PROFIL.wunschdauerMin;
  const dauerWert = dauer ?? Math.min(dauerMax, Math.max(dauerMin, Math.round(vorschlagDauer / dauerSchritt) * dauerSchritt));

  const erstelle = async (zirkelId?: string, workout?: EigenesWorkout) => {
    if (laeuft) return;
    setLaeuft(true);
    const zeit = lokaleZeit();
    const kraft = zirkelId === undefined && workout === undefined;
    const extra = {
      ...(angebot !== null ? { erholungswoche: erholung } : {}), laenger: kraft && dauer !== null && dauer > vorschlagDauer,
      ...(fragen.prognoseAbfragen ? { tage } : {}),
    };
    const eingabe: EinheitEingabe = {
      jetzt: zeit, ortId, prognose, morgenWieder: kraft && morgenWieder, laenger: false, zirkelId,
      klassisch: art === 'klassisch',
      ...(angebot !== null ? { erholungswoche: erholung } : {}),
      ...(kraft ? mitMuskeln : {}),
      ...(kraft && dauer !== null ? { dauerMin: dauer } : {}),
    };
    const einheit = workout ? workoutEinheit(z, workout, eingabe) : erstelleEinheit(z, eingabe);
    try {
      await (gezielt ? speichereErgaenzung(einheit) : speichereNeueEinheit(einheit, prognose, zeit, extra));
      navigate(`/vorschau/${einheit.id}`, { replace: true });
    } catch {
      setFehler(true);
      setLaeuft(false);
    }
  };


  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col px-seite pt-8 pb-8">
      <header className="mb-6 flex items-center gap-3">
        <Link to="/" aria-label={tr('Zurück', 'Back')} className="-ml-3 flex size-touch items-center justify-center text-text">
          <Icon name="zurueck" />
        </Link>
        <h1 className="text-screen font-extrabold">{tr('Vor dem Start', 'Before you start')}</h1>
      </header>
      <div className="flex flex-col gap-5">
        {fehler && <Fehler meldungen={[tr('Speichern hat nicht geklappt. Bitte versuche es noch einmal.', "Saving didn't work. Please try again.")]} />}
        {fragen.prognoseAbfragen && (
          <Karte titel={tr('An welchen Tagen trainierst du diese Woche?', 'Which days are you training this week?')}
            hinweis={nachPause
              ? tr('Du hast länger pausiert. Wähle die restlichen Tage neu; heute ist dabei.', 'You took a longer break. Choose the remaining days again; today is included.')
              : tr('Nur bei der ersten Einheit der Woche; heute ist dabei. Auf Heute siehst du dann, was an jedem Tag geplant ist.', "Only for the first session of the week; today is included. On Today you'll then see what is planned for each day.")}>
            <TageWahl wert={tage} ab={heute} max={maxOffeneTage(z, jetzt)}
              onChange={(neu) => {
                const mitHeute = [...new Set([heute, ...neu])].sort((a, b) => a - b);
                setTage(mitHeute);
                setMorgenWieder(mitHeute.includes(heute + 1));
              }} />
          </Karte>
        )}
        {angebot !== null && (
          <Karte titel={tr('Diese Woche als Erholungswoche?', 'Make this a recovery week?')}
            hinweis={tr(`${GRUND_TEXT[angebot]} Halbes Volumen hilft dir, dich zu erholen; die Gewichte bleiben gleich.`, `${GRUND_TEXT[angebot]} Half the volume helps you recover; the weights stay the same.`)}>
            <Auswahl optionen={JA_NEIN} wert={jaNein(erholung)} spalten={2}
              onChange={(w) => { setErholung(w === 'ja'); if (w === 'ja' && zirkelModus) setZirkelModus(false); }} />
          </Karte>
        )}
        {(modus !== 'kraft' || details) && (
          <Karte titel={tr('Wo trainierst du?', 'Where are you training?')}>
            <Auswahl optionen={z.orte.map((o) => ({ wert: o.id, text: o.name }))} wert={ortId} onChange={setOrtId} />
          </Karte>
        )}
        {modus === 'workout' ? (
          <>
            <Karte titel={tr('Welches Workout?', 'Which workout?')}>
              {workouts.length === 0 && <Hinweis>{tr('Du hast noch kein eigenes Workout.', "You don't have a custom workout yet.")}</Hinweis>}
              <ul>
                {workouts.map((w) => {
                  const fehlen = workoutAmOrt(z, w, ortId, jetzt).fehlen.length;
                  const best = workoutBestzeit(z, w, ortId, jetzt);
                  const zusatz = [
                    fehlen > 0 && tr(`${fehlen} ${fehlen === 1 ? 'Übung geht' : 'Übungen gehen'} hier nicht`, `${fehlen} ${fehlen === 1 ? "exercise isn't possible" : "exercises aren't possible"} here`),
                    w.art === 'zirkel' && (best !== undefined ? tr(`Bestzeit ${zeitText(best)}`, `Best time ${zeitText(best)}`) : tr('noch keine Bestzeit', 'no best time yet')),
                  ].filter(Boolean).join(' · ');
                  const leer = fehlen === w.uebungen.length;
                  return (
                    <li key={w.id} className="border-b border-linie last:border-b-0">
                      <button type="button" disabled={laeuft || leer} onClick={() => void erstelle(undefined, w)}
                        className="flex min-h-[60px] w-full items-center gap-3 py-3 text-left disabled:opacity-50">
                        <span className="flex-1">
                          <span className="block text-gross font-semibold">{w.name}</span>
                          <span className="block text-hinweis text-gedaempft">{workoutText(w)}{zusatz && ` · ${zusatz}`}</span>
                        </span>
                        <span className="text-gedaempft"><Icon name="weiter" groesse={20} /></span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3 flex flex-wrap gap-x-4">
                <Link to="/uebungen/workouts/neu?zurueck=start" className="flex min-h-touch items-center text-basis font-semibold text-akzent">{tr('+ Neues Workout', '+ New workout')}</Link>
                {workouts.length > 0 && (
                  <Link to="/uebungen/workouts" className="flex min-h-touch items-center text-basis font-semibold text-akzent">{tr('Workouts bearbeiten', 'Edit workouts')}</Link>
                )}
              </div>
            </Karte>
            {workouts.some((w) => w.art === 'liste') && (
              <Karte titel={tr('Wie trainierst du heute?', 'How are you training today?')}
                hinweis={art === 'kombi'
                  ? tr('Kombi: je ein Satz jeder Übung der Runde, dann Pause. Gilt für Übungslisten.', 'Combo: one set of each exercise in the round, then rest. Applies to exercise lists.')
                  : tr('Klassisch: alle Sätze einer Übung, dann die nächste. Gilt für Übungslisten.', 'Classic: all sets of one exercise, then the next. Applies to exercise lists.')}>
                <Auswahl optionen={ARTEN} wert={art} spalten={2} onChange={setArt} />
              </Karte>
            )}
          </>
        ) : zirkelModus ? (
          <Karte titel={tr('Welcher Zirkel?', 'Which circuit?')} hinweis={fragen.zirkelVorschlag ? tr('Diese Woche ist ein Zirkel dran.', "It's time for a circuit this week.") : undefined}>
            <ul>
              {z.katalog.zirkel.map((x) => {
                const best = bestzeiten.get(x.id);
                return (
                  <li key={x.id} className="border-b border-linie last:border-b-0">
                    <button type="button" disabled={laeuft} onClick={() => void erstelle(x.id)}
                      className="flex min-h-[60px] w-full items-center gap-3 py-3 text-left">
                      <span className="flex-1">
                        <span className="block text-gross font-semibold">{x.name}</span>
                        <span className="block text-hinweis text-gedaempft">
                          {tr('ca.', 'approx.')} {zirkelDauer.get(x.id)} {tr('Min ·', 'min ·')} {best !== undefined ? tr(`Bestzeit ${zeitText(best)}`, `Best time ${zeitText(best)}`) : tr('noch keine Bestzeit', 'no best time yet')}
                        </span>
                      </span>
                      <span className="text-gedaempft"><Icon name="weiter" groesse={20} /></span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Karte>
        ) : !details ? (
          <>
            {/* Eine Zeile statt drei Fragen (Entscheidung 21.10.2026); „Ändern“ zeigt die Auswahl. */}
            <section className="flex items-center gap-3 rounded-karte border border-rand bg-flaeche px-5 py-4">
              <p className="flex-1 text-gross font-semibold">
                {[
                  z.orte.find((o) => o.id === ortId)?.name,
                  art === 'kombi' ? tr('Kombi', 'Combo') : tr('Klassisch', 'Classic'),
                  morgenWieder ? tr('morgen wieder', 'training tomorrow') : tr('morgen frei', 'tomorrow off'),
                ].filter(Boolean).join(' · ')}
                <span className="block text-hinweis font-normal text-gedaempft">{muskelText(gewaehlt)}</span>
              </p>
              <button type="button" onClick={() => setDetails(true)}
                className="flex min-h-touch items-center text-basis font-semibold text-akzent">{tr('Ändern', 'Change')}</button>
            </section>
            <Karte titel={tr('Wie lange trainierst du?', 'How long are you training?')}
              hinweis={dauer === null
                ? fragen.laengerAnbieten
                  ? tr('Diese Woche hast du wenige Einheiten. Mit mehr Zeit schaffst du mehr Sätze.', 'You have few sessions this week. With more time you get more sets done.')
                  : tr('Vorschlag der App. Zusätzliche Sätze kürzen spätere Einheiten der Woche nicht.', "Suggested by the app. Extra sets don't shorten later sessions this week.")
                : geplantDauer < dauer - 2
                  ? tr(`Mehr passt heute nicht: ca. ${geplantDauer} Min.`, `No more fits in today: approx. ${geplantDauer} min.`)
                  : tr(`Geplant: ca. ${geplantDauer} Min. Zusätzliche Sätze kürzen spätere Einheiten der Woche nicht.`, `Planned: approx. ${geplantDauer} min. Extra sets don't shorten later sessions this week.`)}>
              <Stepper wert={dauerWert} min={dauerMin} max={dauerMax} schritt={dauerSchritt} einheit={tr('Min', 'min')}
                label={tr('Dauer', 'Duration')} onChange={setDauer} />
            </Karte>
          </>
        ) : (
          <>
            <Karte titel={tr('Wie trainierst du heute?', 'How are you training today?')}
              hinweis={art === 'kombi'
                ? tr('Kombi: je ein Satz jeder Übung der Runde, dann Pause. Spart Zeit.', 'Combo: one set of each exercise in the round, then rest. Saves time.')
                : tr('Klassisch: alle Sätze einer Übung, dann die nächste.', 'Classic: all sets of one exercise, then the next.')}>
              <Auswahl optionen={ARTEN} wert={art} spalten={2} onChange={setArt} />
            </Karte>
            <Karte titel={tr('Morgen wieder trainieren?', 'Training again tomorrow?')}
              hinweis={tr('Bei Ja trainierst du heute nur Ober- oder Unterkörper, damit morgen die andere Hälfte frisch ist.', 'If yes, you only train upper or lower body today, so the other half is fresh tomorrow.')}>
              <Auswahl optionen={JA_NEIN} wert={jaNein(morgenWieder)} spalten={2}
                onChange={(w) => { setMorgenWieder(w === 'ja'); setMuskeln(null); }} />
            </Karte>
            <Karte titel={tr('Welche Muskeln heute?', 'Which muscles today?')}
              hinweis={vorschlag.nichtErholt.length > 0
                ? tr('Vorausgewählt ist der Vorschlag. Nicht erholte Muskeln kannst du trotzdem wählen; dann steigt das Risiko einer Überlastung.', "The suggestion is preselected. You can still choose muscles that haven't recovered, but the risk of overloading them goes up.")
                : tr('Vorausgewählt ist der Vorschlag. Tippe, um Muskeln dazuzunehmen oder wegzulassen, z. B. bei Muskelkater.', "The suggestion is preselected. Tap to add or leave out muscles, e.g. if you're sore.")}>
              <div className="flex flex-wrap gap-2">
                {ANZEIGE_BEREICHE.map((b) => {
                  // „Beine“ steht für alle Beinmuskeln (Entscheidung 23.11.2026)
                  const an = b.muskeln.some((m) => gewaehlt.includes(m));
                  const nichtErholt = b.muskeln.every((m) => vorschlag.nichtErholt.includes(m));
                  return (
                    <Chip key={b.name} aktiv={an}
                      onClick={() => setMuskeln(an ? gewaehlt.filter((x) => !b.muskeln.includes(x))
                        : MUSKELN.filter((x) => gewaehlt.includes(x)
                          || (b.muskeln.includes(x) && (nichtErholt || !vorschlag.nichtErholt.includes(x)))))}>
                      {b.name}
                      {nichtErholt && <span className="block text-hinweis font-normal text-gedaempft">{tr('nicht erholt', 'not recovered')}</span>}
                    </Chip>
                  );
                })}
              </div>
            </Karte>
            <Karte titel={tr('Wie lange trainierst du?', 'How long are you training?')}
              hinweis={dauer === null
                ? fragen.laengerAnbieten
                  ? tr('Diese Woche hast du wenige Einheiten. Mit mehr Zeit schaffst du mehr Sätze.', 'You have few sessions this week. With more time you get more sets done.')
                  : tr('Vorschlag der App. Zusätzliche Sätze kürzen spätere Einheiten der Woche nicht.', "Suggested by the app. Extra sets don't shorten later sessions this week.")
                : geplantDauer < dauer - 2
                  ? tr(`Mehr passt heute nicht: ca. ${geplantDauer} Min.`, `No more fits in today: approx. ${geplantDauer} min.`)
                  : tr(`Geplant: ca. ${geplantDauer} Min. Zusätzliche Sätze kürzen spätere Einheiten der Woche nicht.`, `Planned: approx. ${geplantDauer} min. Extra sets don't shorten later sessions this week.`)}>
              <Stepper wert={dauerWert} min={dauerMin} max={dauerMax} schritt={dauerSchritt} einheit={tr('Min', 'min')}
                label={tr('Dauer', 'Duration')} onChange={setDauer} />
            </Karte>
          </>
        )}
      </div>
      <div className="mt-auto flex flex-col gap-2 pt-8">
        {modus === 'workout' ? (
          <>
            <Hinweis>{tr('Tippe auf ein Workout, um es zu erstellen.', 'Tap a workout to create it.')}</Hinweis>
            <Knopf art="schlicht" onClick={() => (gezielt ? navigate('/') : setModus('kraft'))}>{gezielt ? tr('Doch Muskelgruppen wählen', 'Choose muscle groups instead') : tr('Doch Einheit der App', "Use the app's session instead")}</Knopf>
          </>
        ) : zirkelModus ? (
          <>
            <Hinweis>{tr('Tippe auf einen Zirkel, um ihn zu erstellen.', 'Tap a circuit to create it.')}</Hinweis>
            <Knopf art="schlicht" onClick={() => setZirkelModus(false)}>{tr('Doch Krafteinheit', 'Strength session instead')}</Knopf>
          </>
        ) : (
          <>
            {gewaehlt.length === 0 && <Hinweis>{tr('Wähle unter „Ändern“ mindestens einen Muskel.', 'Choose at least one muscle under “Change”.')}</Hinweis>}
            <Knopf onClick={() => void erstelle()} deaktiviert={laeuft || gewaehlt.length === 0}>{tr('Einheit erstellen', 'Create session')}</Knopf>
            {mitZirkel && <Knopf art="schlicht" onClick={() => setZirkelModus(true)}>{tr('Stattdessen Zirkel', 'Circuit instead')}</Knopf>}
            <Knopf art="schlicht" onClick={() => setModus('workout')}>{tr('Eigenes Workout', 'Custom workout')}</Knopf>
          </>
        )}
      </div>
    </main>
  );
}

// Kurzfassung der Muskeln für die Zeile oben: alle zehn heißen „Ganzkörper“.
function muskelText(muskeln: readonly Muskel[]): string {
  if (muskeln.length === MUSKELN.length) return tr('Ganzkörper', 'Full body');
  if (muskeln.length === 0) return tr('Keine Muskeln gewählt', 'No muscles selected');
  return ANZEIGE_BEREICHE.filter((b) => b.muskeln.some((m) => muskeln.includes(m))).map((b) => b.name).join(', ');
}
