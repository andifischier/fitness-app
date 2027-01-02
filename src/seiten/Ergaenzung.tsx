// Heute im Modus „Gezielte Ergänzung“ (Entscheidungen 02.01.2027): Muskelgruppen (ausgewogener Vorschlag schon
// ausgewählt), Ort, Dauer und Kombi oder Klassisch auf einer Seite, dann „Einheit erstellen“.
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { speichereErgaenzung, verwerfeEinheit } from '../daten/speichern';
import { lokaleZeit } from '../daten/zeit';
import { ergaenzungVorschlag, planeErgaenzung, type ErgaenzungPlan } from '../logik/ergaenzung';
import { aktuelleEinheit, backupErinnerung } from '../logik/heute';
import { PROFIL } from '../konfiguration';
import { MUSKELN, type AppZustand, type Einheit, type Muskel } from '../logik/typen';
import { Auswahl, Chip, Fehler, Hinweis, Karte, Knopf, Stepper } from '../ui/bausteine';
import { Titel, WochenBackup } from '../ui/heuteTeile';
import { ANZEIGE_BEREICHE, einheitName } from '../ui/texte';
import { einstellungenAus } from '../ui/useZustand';
import { tr } from '../sprache';

const ARTEN = [{ wert: 'kombi', text: tr('Kombi', 'Combo') }, { wert: 'klassisch', text: tr('Klassisch', 'Classic') }] as const;

export function ErgaenzungHeute({ z, jetzt }: { z: AppZustand; jetzt: string }) {
  const aktuell = aktuelleEinheit(z, jetzt);
  return (
    <div className="mt-6 flex flex-col gap-5">
      {aktuell ? <Erstellt z={z} einheit={aktuell} /> : <Wahl z={z} jetzt={jetzt} />}
      {backupErinnerung(z, jetzt) && <WochenBackup />}
    </div>
  );
}

function Erstellt({ z, einheit }: { z: AppZustand; einheit: Einheit }) {
  const navigate = useNavigate();
  const laeuft = einheit.status === 'laufend';
  return (
    <Karte>
      <p className="text-basis text-gedaempft">{laeuft ? tr('Unterbrochene Einheit', 'Paused session') : tr('Erstellte Einheit', 'Created session')}</p>
      <Titel titel={einheitName(z, einheit)} text={tr(`ca. ${einheit.geschaetzteDauerMin} Min`, `approx. ${einheit.geschaetzteDauerMin} min`)} />
      {laeuft
        ? <Knopf onClick={() => navigate(`/training/${einheit.id}`)}>{tr('Fortsetzen', 'Resume')}</Knopf>
        : (
          <div className="flex flex-col gap-2">
            <Knopf onClick={() => navigate(`/vorschau/${einheit.id}`)}>{tr('Vorschau öffnen', 'Open preview')}</Knopf>
            <Knopf art="schlicht" onClick={() => void verwerfeEinheit(einheit.id)}>{tr('Neu erstellen', 'Create again')}</Knopf>
          </div>
        )}
    </Karte>
  );
}

function Wahl({ z, jetzt }: { z: AppZustand; jetzt: string }) {
  const navigate = useNavigate();
  const [ortId, setOrtId] = useState(() => (z.orte.find((o) => o.standard) ?? z.orte[0])!.id);
  const [dauerMin, setDauer] = useState(einstellungenAus(z).standardDauerMin);
  const [art, setArt] = useState<'kombi' | 'klassisch'>('kombi');
  // Der Vorschlag folgt Ort und Dauer, bis der Nutzer selbst wählt.
  const [eigene, setEigene] = useState<Muskel[] | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState(false);
  const klassisch = art === 'klassisch';
  const vorschlag = useMemo(() => ergaenzungVorschlag(z, { jetzt, ortId, dauerMin, klassisch }), [z, jetzt, ortId, dauerMin, klassisch]);
  const muskeln = eigene ?? vorschlag;
  const plan = useMemo(() => planeErgaenzung(z, { jetzt, ortId, dauerMin, klassisch, muskeln }), [z, jetzt, ortId, dauerMin, klassisch, muskeln]);
  const leer = plan.einheit.bloecke.length === 0;
  const { min, max, schritt } = PROFIL.wunschdauerMin;

  const erstelle = async () => {
    if (laeuft) return;
    setLaeuft(true);
    try {
      const { einheit } = planeErgaenzung(z, { jetzt: lokaleZeit(), ortId, dauerMin, klassisch, muskeln });
      await speichereErgaenzung(einheit);
      navigate(`/vorschau/${einheit.id}`);
    } catch {
      setFehler(true);
      setLaeuft(false);
    }
  };

  return (
    <>
      {fehler && <Fehler meldungen={[tr('Speichern hat nicht geklappt. Bitte versuche es noch einmal.', "Saving didn't work. Please try again.")]} />}
      <Karte titel={tr('Was willst du trainieren?', 'What do you want to train?')}
        hinweis={eigene === null
          ? tr('Vorschlag für die Ausgewogenheit: was hier zuletzt am wenigsten dran war. Für Beine, Bauch und Brust ist Freeletics geschätzt mitgezählt.', 'Suggested for balance: what you trained least here recently. For legs, abs and chest, Freeletics is included as an estimate.')
          : tr('Deine Auswahl. Die App geht davon aus, dass diese Muskeln fit sind.', 'Your choice. The app assumes these muscles are fresh.')}>
        <div className="flex flex-wrap gap-2">
          {ANZEIGE_BEREICHE.map((b) => {
            const an = b.muskeln.some((m) => muskeln.includes(m));
            return (
              <Chip key={b.name} aktiv={an}
                onClick={() => setEigene(MUSKELN.filter((m) => (b.muskeln.includes(m) ? !an : muskeln.includes(m))))}>
                {b.name}
              </Chip>
            );
          })}
        </div>
        {eigene !== null && (
          <div className="mt-2"><Knopf art="schlicht" onClick={() => setEigene(null)}>{tr('Zurück zum Vorschlag', 'Back to the suggestion')}</Knopf></div>
        )}
      </Karte>
      <Karte titel={tr('Wie lange trainierst du?', 'How long are you training?')} hinweis={muskeln.length > 0 ? dauerText(plan, dauerMin) : undefined}>
        <Stepper wert={dauerMin} min={min} max={max} schritt={schritt} einheit={tr('Min', 'min')} label={tr('Dauer', 'Duration')} onChange={setDauer} />
      </Karte>
      {z.orte.length > 1 && (
        <Karte titel={tr('Wo trainierst du?', 'Where are you training?')}>
          <Auswahl optionen={z.orte.map((o) => ({ wert: o.id, text: o.name }))} wert={ortId} onChange={setOrtId} />
        </Karte>
      )}
      <Karte titel={tr('Wie trainierst du heute?', 'How are you training today?')}
        hinweis={klassisch
          ? tr('Klassisch: alle Sätze einer Übung, dann die nächste.', 'Classic: all sets of one exercise, then the next.')
          : tr('Kombi: je ein Satz jeder Übung der Runde, dann Pause. Spart Zeit.', 'Combo: one set of each exercise in the round, then rest. Saves time.')}>
        <Auswahl optionen={ARTEN} wert={art} spalten={2} onChange={setArt} />
      </Karte>
      <div className="flex flex-col gap-2">
        {muskeln.length === 0 && <Hinweis>{tr('Wähle mindestens eine Muskelgruppe.', 'Choose at least one muscle group.')}</Hinweis>}
        {plan.ohneUebung.length > 0 && (
          <Hinweis>{tr('Hier geht keine Übung für:', 'No exercise is possible here for:')} {ANZEIGE_BEREICHE.filter((b) => b.muskeln.some((m) => plan.ohneUebung.includes(m))).map((b) => b.name).join(', ')}.</Hinweis>
        )}
        <Knopf onClick={() => void erstelle()} deaktiviert={laeuft || leer}>{tr('Einheit erstellen', 'Create session')}</Knopf>
        <Knopf art="schlicht" onClick={() => navigate('/start?workout=1')}>{tr('Eigenes Workout', 'Custom workout')}</Knopf>
      </div>
    </>
  );
}

// Hinweis unter der Dauer: zu knapp, kürzer als gewünscht oder die geplante Dauer.
function dauerText({ einheit, knapp, voll, empfohlenMin }: ErgaenzungPlan, dauerMin: number): string | undefined {
  const d = einheit.geschaetzteDauerMin;
  if (d === 0) return undefined;
  if (knapp) {
    const laenger = d > dauerMin ? tr(` Mit mindestens 3 Sätzen je Muskelgruppe werden es ca. ${d} Min.`, ` With at least 3 sets per muscle group it will take approx. ${d} min.`) : '';
    return (empfohlenMin !== undefined
      ? tr(`Für so viele Muskeln sind ${dauerMin} Min knapp. Wähle weniger oder nimm dir ${empfohlenMin} Min.`, `${dauerMin} min is tight for this many muscles. Choose fewer or take ${empfohlenMin} min.`)
      : tr(`Für so viele Muskeln sind ${dauerMin} Min knapp. Wähle weniger.`, `${dauerMin} min is tight for this many muscles. Choose fewer.`)) + laenger;
  }
  if (voll && d < dauerMin) return tr(`Nach ca. ${d} Min sind diese Muskeln ausgepowert. Mehr bringt heute kaum etwas.`, `After approx. ${d} min these muscles are spent. More adds little today.`);
  return tr(`Geplant: ca. ${d} Min.`, `Planned: approx. ${d} min.`);
}
