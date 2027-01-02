import { useState } from 'react';
import { useNavigate } from 'react-router';
import { STANDARD_PRIORITAETEN } from '../../konfiguration';
import { aendereEinstellungen, setzeZurueck } from '../../daten/speichern';
import { sperreAktiv } from '../../logik/einstellungen';
import { MUSKELN, type Einstellungen } from '../../logik/typen';
import { lokaleZeit } from '../../daten/zeit';
import { kannTeilen, sichereBackup } from '../../ui/backupSichern';
import { Auswahl, Hinweis, Karte, Knopf, Laedt, Seite, Zeile } from '../../ui/bausteine';
import { datumText, kleinerAnfang, LEVEL_NAMEN, ZIEL_NAMEN, ZIRKEL_ANTEIL_NAMEN } from '../../ui/texte';
import { SprachKarte } from '../../ui/sprachwahl';
import { einstellungenAus, useZustand } from '../../ui/useZustand';
import { tr } from '../../sprache';

export function EinstellungenSeite() {
  const z = useZustand();
  if (!z) return <Laedt />;
  const e = einstellungenAus(z);
  const jetzt = lokaleZeit();
  const orte = z.orte.length === 0
    ? tr('Noch kein Ort', 'No location yet')
    : [...z.orte].sort((a, b) => Number(b.standard) - Number(a.standard)).map((o) => o.name).join(', ');
  const gezielt = e.modus === 'ergaenzung';
  const standardPrio = MUSKELN.every((m) => e.prioritaeten[m] === STANDARD_PRIORITAETEN[m]);
  const aktiv = e.einschraenkungen.filter((s) => sperreAktiv(s, jetzt)).length;

  return (
    <Seite titel={tr('Einstellungen', 'Settings')}>
      <ModusKarte e={e} />
      <Karte>
        <Zeile zu="/einstellungen/orte" titel={tr('Orte und Equipment', 'Locations and equipment')} wert={orte} />
        <Zeile zu="/einstellungen/profil" titel={tr('Profil', 'Profile')}
          wert={`${LEVEL_NAMEN[e.level]} · ${e.ziele.map((x) => ZIEL_NAMEN[x]).join(', ')}`} />
        <Zeile zu="/einstellungen/prioritaeten" titel={tr('Muskelprioritäten', 'Muscle priorities')}
          wert={gezielt ? tr('Nur im Trainingsplan', 'Training plan only') : standardPrio ? tr('Alle normal', 'All normal') : tr('Angepasst', 'Customised')} />
        <Zeile zu="/einstellungen/training" titel={gezielt ? tr('Dauer und Pausen', 'Duration and rest') : tr('Dauer, Zirkel und Pausen', 'Duration, circuits and rest')}
          wert={gezielt ? tr(`${e.standardDauerMin} Min`, `${e.standardDauerMin} min`) : tr(`${e.standardDauerMin} Min · Zirkel ${kleinerAnfang(ZIRKEL_ANTEIL_NAMEN[e.zirkelAnteil])}`, `${e.standardDauerMin} min · circuits ${kleinerAnfang(ZIRKEL_ANTEIL_NAMEN[e.zirkelAnteil])}`)} />
        <Zeile zu="/einstellungen/einschraenkungen" titel={tr('Einschränkungen', 'Restrictions')}
          wert={aktiv === 0 ? tr('Keine aktiv', 'None active') : aktiv === 1 ? tr('1 aktiv', '1 active') : tr(`${aktiv} aktiv`, `${aktiv} active`)} />
        <Zeile zu="/einstellungen/backup" titel="Backup"
          wert={e.letztesBackup ? tr(`Letztes Backup: ${datumText(e.letztesBackup)}`, `Last backup: ${datumText(e.letztesBackup)}`) : tr('Noch kein Backup', 'No backup yet')} />
      </Karte>
      <SprachKarte />
      <Zuruecksetzen />
    </Seite>
  );
}

// Trainingsmodus (Entscheidung 02.01.2027); beide Modi nutzen dieselben Daten.
function ModusKarte({ e }: { e: Einstellungen }) {
  const modus = e.modus ?? 'plan';
  return (
    <Karte titel={tr('Trainingsmodus', 'Training mode')}
      hinweis={modus === 'plan'
        ? tr('Die App plant deine ganze Woche mit Trainingstagen, Wochenziel und Erholung.', 'The app plans your whole week with training days, weekly targets and recovery.')
        : tr('Muskelaufbau neben einem anderen Training, z. B. Freeletics: Du wählst die Muskelgruppen, die App baut das Training dafür.', 'Muscle building alongside other training, e.g. Freeletics: you choose the muscle groups, the app builds the workout.')}>
      <Auswahl spalten={2} wert={modus} onChange={(m) => void aendereEinstellungen((x) => ({ ...x, modus: m }))}
        optionen={[{ wert: 'plan', text: tr('Trainingsplan', 'Training plan') }, { wert: 'ergaenzung', text: tr('Gezielte Ergänzung', 'Targeted add-on') }]} />
    </Karte>
  );
}

// App zurücksetzen (Entscheidung 21.10.2026): zuerst Backup anbieten, dann noch einmal bestätigen;
// danach beginnt die App mit dem Onboarding.
function Zuruecksetzen() {
  const navigate = useNavigate();
  const [schritt, setSchritt] = useState<'zu' | 'backup' | 'bestaetigen'>('zu');
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string>();
  const sichern = async (art: 'teilen' | 'speichern') => {
    setLaeuft(true);
    setFehler(undefined);
    try {
      if ((await sichereBackup(art)) !== 'abgebrochen') setSchritt('bestaetigen');
    } catch {
      setFehler(tr('Das Backup hat nicht geklappt. Bitte versuche es noch einmal.', "The backup didn't work. Please try again."));
    }
    setLaeuft(false);
  };
  const loeschen = async () => {
    setLaeuft(true);
    setFehler(undefined);
    try {
      await setzeZurueck();
      navigate('/onboarding/1', { replace: true });
    } catch {
      setFehler(tr('Zurücksetzen hat nicht geklappt. Deine Daten sind unverändert.', "The reset didn't work. Your data is unchanged."));
      setLaeuft(false);
    }
  };
  return (
    <Karte titel={tr('Von vorn beginnen', 'Start over')} hinweis={tr('Löscht alle Daten: Orte, Profil, Trainings und Fortschritt. Danach startest du mit dem Onboarding.', 'Deletes all data: locations, profile, workouts and progress. You then start again with the setup.')}>
      {schritt === 'zu' && <Knopf art="sekundaer" onClick={() => setSchritt('backup')}>{tr('App zurücksetzen', 'Reset app')}</Knopf>}
      {schritt === 'backup' && (
        <div className="flex flex-col gap-3">
          <p className="text-basis font-semibold">{tr('Vorher ein Backup sichern?', 'Save a backup first?')}</p>
          <Hinweis>{tr('Mit dem Backup kannst du alles später unter Backup wieder einlesen.', 'With the backup you can restore everything later under Backup.')}</Hinweis>
          {kannTeilen() && <Knopf onClick={() => void sichern('teilen')} deaktiviert={laeuft}>{tr('In Drive sichern', 'Save to Drive')}</Knopf>}
          <Knopf art={kannTeilen() ? 'sekundaer' : 'primaer'} onClick={() => void sichern('speichern')} deaktiviert={laeuft}>
            {tr('Auf dem Handy speichern', 'Save on phone')}
          </Knopf>
          <Knopf art="schlicht" onClick={() => setSchritt('bestaetigen')}>{tr('Ohne Backup weiter', 'Continue without backup')}</Knopf>
          <Knopf art="schlicht" onClick={() => setSchritt('zu')}>{tr('Abbrechen', 'Cancel')}</Knopf>
        </div>
      )}
      {schritt === 'bestaetigen' && (
        <div className="flex flex-col gap-3">
          <p className="text-basis font-semibold">{tr('Wirklich alle Daten löschen? Das lässt sich nur mit einem Backup rückgängig machen.', 'Really delete all data? This can only be undone with a backup.')}</p>
          <Knopf onClick={() => void loeschen()} deaktiviert={laeuft}>{tr('Alles löschen', 'Delete everything')}</Knopf>
          <Knopf art="sekundaer" onClick={() => setSchritt('zu')}>{tr('Abbrechen', 'Cancel')}</Knopf>
        </div>
      )}
      {fehler && <p role="alert" className="mt-3 text-hinweis font-semibold">{fehler}</p>}
    </Karte>
  );
}
