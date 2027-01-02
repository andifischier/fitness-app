import { PROFIL, STANDARD_PRIORITAETEN, ZEITBUDGET } from '../../konfiguration';
import { aendereEinstellungen, speicherePrioritaeten } from '../../daten/speichern';
import { MUSKELN, PRIORITAETEN, type Einstellungen, type Muskel, type Prioritaet } from '../../logik/typen';
import { Auswahl, Hinweis, Karte, Knopf, Laedt, Mehrfachauswahl, Schalter, Seite, Stepper } from '../../ui/bausteine';
import {
  ANZEIGE_BEREICHE, LEVEL_NAMEN, MUSKEL_NAMEN, PRIORITAET_NAMEN, RESERVE_NAMEN, ZIEL_NAMEN, ZIRKEL_ANTEIL_NAMEN,
} from '../../ui/texte';
import { einstellungenAus, useZustand } from '../../ui/useZustand';
import { tr } from '../../sprache';

const optionen = <K extends string>(namen: Record<K, string>) =>
  (Object.keys(namen) as K[]).map((wert) => ({ wert, text: namen[wert] }));

const setze = (teil: Partial<Einstellungen>) => aendereEinstellungen((e) => ({ ...e, ...teil }));

export function ProfilSeite() {
  const z = useZustand();
  if (!z) return <Laedt />;
  const e = einstellungenAus(z);
  const { min, max } = PROFIL.einheitenProWoche;
  return (
    <Seite titel={tr('Profil', 'Profile')} zurueck="/einstellungen">
      <Karte titel={tr('Ziele', 'Goals')} hinweis={tr(`Mehrfachauswahl. Kraft: Die Hauptübung jeder Grundbewegung mit Gewicht kommt 2 von 3 Malen dran und nutzt ${PROFIL.kraftBereich.von} bis ${PROFIL.kraftBereich.bis} Wiederholungen.`, `Choose one or more. Strength: the main weighted exercise of each basic movement comes up 2 out of 3 times and uses ${PROFIL.kraftBereich.von} to ${PROFIL.kraftBereich.bis} reps.`)}>
        <Mehrfachauswahl
          optionen={optionen(ZIEL_NAMEN)} werte={e.ziele}
          onChange={(ziele) => { if (ziele.length > 0) void setze({ ziele }); }}
        />
      </Karte>
      <Karte titel={tr('Trainingslevel', 'Training level')} hinweis={tr('Bestimmt Startwerte, solange es keinen Testtag gibt.', 'Sets your starting values until you do a test day.')}>
        <Auswahl optionen={optionen(LEVEL_NAMEN)} wert={e.level} onChange={(level) => void setze({ level })} />
      </Karte>
      <Karte titel={tr('Übliche Einheiten pro Woche', 'Usual sessions per week')}
        hinweis={tr('Nur der Vorschlag, wie viele Trainingstage die App zu Wochenbeginn vorauswählt.', 'Only the suggested number of training days the app preselects at the start of the week.')}>
        <Auswahl
          spalten={6} wert={e.ueblicheEinheiten} onChange={(n) => void setze({ ueblicheEinheiten: n })}
          optionen={Array.from({ length: max - min + 1 }, (_, i) => ({ wert: min + i, text: String(min + i) }))}
        />
      </Karte>
      <Karte titel={tr('Ziel-Reserve', 'Target reserve')} hinweis={tr('So viele Wiederholungen sollten am Ende eines Satzes noch gehen.', 'How many more reps you should still be able to do at the end of a set.')}>
        <Auswahl optionen={optionen(RESERVE_NAMEN)} wert={e.zielReserve} onChange={(zielReserve) => void setze({ zielReserve })} />
      </Karte>
      <PlatzKarte e={e} />
    </Seite>
  );
}

// Platz zum Gehen (Entscheidung 29.10.2026, Standard aus); auch im Onboarding genutzt.
export function PlatzKarte({ e }: { e: Einstellungen }) {
  return (
    <Karte>
      <Schalter titel={tr('Platz zum Gehen', 'Room to walk')} an={e.platzZumGehen === true}
        hinweis={tr('Etwa 10 Schritte am Stück, z. B. für Ausfallschritte gehend. Ohne Platz plant die App solche Übungen nicht ein.', "About 10 steps in a row, e.g. for walking lunges. Without the room, the app doesn't plan such exercises.")}
        onChange={(an) => void setze({ platzZumGehen: an })} />
    </Karte>
  );
}

export function PrioritaetenSeite() {
  const z = useZustand();
  if (!z) return <Laedt />;
  return (
    <Seite titel={tr('Muskelprioritäten', 'Muscle priorities')} zurueck="/einstellungen">
      <Hinweis>{tr('Höhere Priorität bekommt mehr Sätze pro Woche. Standard: alle normal.', 'Higher priority gets more sets per week. Default: all normal.')}</Hinweis>
      <PrioritaetenListe e={einstellungenAus(z)} />
    </Seite>
  );
}

// Prioritäten je Muskel; auch im Onboarding genutzt.
export function PrioritaetenListe({ e }: { e: Einstellungen }) {
  const setzePrio = (ms: readonly Muskel[], p: Prioritaet) =>
    void speicherePrioritaeten({ ...e.prioritaeten, ...Object.fromEntries(ms.map((m) => [m, p])) });
  // Quadrizeps, Gesäß und hintere Oberschenkel als „Beine“ (Entscheidung 23.11.2026); die Waden bleiben
  // eine eigene Zeile, weil sie standardmäßig weniger Sätze bekommen (Annahme 23.11.2026).
  const zeilen: { name: string; muskeln: readonly Muskel[] }[] = ANZEIGE_BEREICHE.flatMap((b) => (b.muskeln.length > 1
    ? [{ ...b, muskeln: b.muskeln.filter((m) => m !== 'Waden') }, { name: MUSKEL_NAMEN.Waden, muskeln: ['Waden'] as const }]
    : [b]));
  const standard = MUSKELN.every((m) => e.prioritaeten[m] === STANDARD_PRIORITAETEN[m]);
  return (
    <>
      <Karte>
        <div className="flex flex-col gap-5">
          {zeilen.map((z) => (
            <div key={z.name}>
              <p className="mb-2 text-basis font-semibold">{z.name}</p>
              <Auswahl
                spalten={4} wert={e.prioritaeten[z.muskeln[0]!]} onChange={(p) => setzePrio(z.muskeln, p)}
                optionen={PRIORITAETEN.map((p) => ({ wert: p, text: PRIORITAET_NAMEN[p] }))}
              />
            </div>
          ))}
        </div>
      </Karte>
      {!standard && (
        <Knopf art="sekundaer" onClick={() => void speicherePrioritaeten(STANDARD_PRIORITAETEN)}>
          {tr('Zurück zu „alle normal“', 'Back to “all normal”')}
        </Knopf>
      )}
    </>
  );
}

export function TrainingSeite() {
  const z = useZustand();
  if (!z) return <Laedt />;
  const e = einstellungenAus(z);
  const gezielt = e.modus === 'ergaenzung';
  const dauer = PROFIL.dauerMin;
  const pause = PROFIL.pausenSek;
  const setzePause = (art: keyof Einstellungen['pausenSek'], sek: number) =>
    void setze({ pausenSek: { ...e.pausenSek, [art]: sek } });
  return (
    <Seite titel={gezielt ? tr('Dauer und Pausen', 'Duration and rest') : tr('Dauer, Zirkel und Pausen', 'Duration, circuits and rest')} zurueck="/einstellungen">
      <Karte titel={tr('Standard-Trainingsdauer', 'Default workout duration')} hinweis={gezielt ? undefined : tr('Bauch und Waden kommen zusätzlich dazu.', 'Abs and calves are added on top.')}>
        <Stepper label={tr('Dauer', 'Duration')} wert={e.standardDauerMin} min={dauer.min} max={dauer.max} schritt={dauer.schritt}
          einheit={tr('Min', 'min')} onChange={(standardDauerMin) => void setze({ standardDauerMin })} />
        {!gezielt && <div className="mt-4">
          <Schalter
            titel={tr('Längere Einheiten anbieten', 'Offer longer sessions')} an={e.laengerAnbieten}
            hinweis={tr(`In Wochen mit 1 bis ${ZEITBUDGET.laengerBisPrognose} Einheiten weist die App vor dem Start darauf hin, dass mehr Zeit mehr Sätze bringt.`, `In weeks with 1 to ${ZEITBUDGET.laengerBisPrognose} sessions, the app points out before you start that more time means more sets.`)}
            onChange={(laengerAnbieten) => void setze({ laengerAnbieten })}
          />
        </div>}
      </Karte>
      {!gezielt && <Karte titel={tr('Anteil Zirkel-Workouts', 'Share of circuit workouts')}>
        <Auswahl spalten={2} optionen={optionen(ZIRKEL_ANTEIL_NAMEN)} wert={e.zirkelAnteil}
          onChange={(zirkelAnteil) => void setze({ zirkelAnteil })} />
      </Karte>}
      <Karte titel={tr('Pausen', 'Rest')} hinweis={tr(`Zwischen den Sätzen, ${pause.min} bis ${pause.max} Sek.`, `Between sets, ${pause.min} to ${pause.max} sec.`)}>
        <div className="flex flex-col gap-4">
          {([['grund', tr('Grundübung', 'Compound exercise')], ['isolation', 'Isolation'], ['supersatz', tr('Kombi (nach jeder Runde)', 'Combo (after each round)')]] as const)
            .map(([art, titel]) => (
              <div key={art} className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-basis font-semibold">{titel}</span>
                <Stepper label={tr(`Pause ${titel}`, `Rest ${titel}`)} wert={e.pausenSek[art]} min={pause.min} max={pause.max}
                  schritt={pause.schritt} einheit={tr('Sek.', 'sec')} onChange={(s) => setzePause(art, s)} />
              </div>
            ))}
        </div>
      </Karte>
    </Seite>
  );
}
