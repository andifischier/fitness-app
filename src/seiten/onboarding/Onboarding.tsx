// Onboarding in 5 Schritten (Spezifikation, Abschnitt „Ablauf Onboarding“). Alle Felder sind mit
// den Standardwerten vorausgefüllt und werden sofort gespeichert; „Weiter“ genügt.
import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { PROFIL, STANDARD_PRIORITAETEN } from '../../konfiguration';
import { aendereEinstellungen, beendeOnboarding } from '../../daten/speichern';
import { lokaleZeit } from '../../daten/zeit';
import { zirkelAnteilFuerZiele } from '../../logik/einstellungen';
import { hatUtensil } from '../../logik/equipment';
import { testtagAusfaelle, testtagLasttests, testtagTests } from '../../logik/testtag';
import { MUSKELN, type AppZustand, type Einstellungen } from '../../logik/typen';
import { Auswahl, Hinweis, Karte, Knopf, Laedt, Mehrfachauswahl, Seite, Stepper } from '../../ui/bausteine';
import { LEVEL_NAMEN, MUSTER_NAMEN, ZIEL_NAMEN, equipmentText } from '../../ui/texte';
import { SprachKarte } from '../../ui/sprachwahl';
import { einstellungenAus, useZustand } from '../../ui/useZustand';
import { EinschraenkungenInhalt } from '../einstellungen/Einschraenkungen';
import { OrteBearbeiten } from '../einstellungen/Orte';
import { PlatzKarte, PrioritaetenListe } from '../einstellungen/Profil';
import { tr } from '../../sprache';

export const SCHRITTE = 5;

const optionen = <K extends string>(namen: Record<K, string>) =>
  (Object.keys(namen) as K[]).map((wert) => ({ wert, text: namen[wert] }));

const setze = (teil: Partial<Einstellungen>) => aendereEinstellungen((e) => ({ ...e, ...teil }));

function Schritt({ nr, hinweis }: { nr: number; hinweis?: string }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1" aria-hidden="true">
        {Array.from({ length: SCHRITTE }, (_, i) => (
          <span key={i} className={`h-1 flex-1 rounded-full ${i < nr ? 'bg-akzent' : 'bg-linie'}`} />
        ))}
      </div>
      <Hinweis>{tr('Schritt', 'Step')} {nr} {tr('von', 'of')} {SCHRITTE}{hinweis ? ` · ${hinweis}` : ''}</Hinweis>
    </div>
  );
}

export function OnboardingSeite() {
  const z = useZustand();
  const nr = Number(useParams().schritt ?? 1);
  // Jeder Schritt beginnt oben. In geschweiften Klammern: Neuere Chrome-Versionen geben bei scrollTo ein
  // Promise zurück, das React sonst als Aufräumfunktion aufruft (Ursache der Abstürze bei „Weiter“).
  useEffect(() => { window.scrollTo(0, 0); }, [nr]);
  if (!Number.isInteger(nr) || nr < 1 || nr > SCHRITTE) return <Navigate to="/onboarding/1" replace />;
  if (!z) return <Laedt />;
  return <Inhalt key={nr} z={z} nr={nr} />;
}

function Inhalt({ z, nr }: { z: AppZustand; nr: number }) {
  const navigate = useNavigate();
  const e = einstellungenAus(z);
  const weiter = () => navigate(`/onboarding/${nr + 1}`);
  const zurueck = nr > 1 ? `/onboarding/${nr - 1}` : undefined;

  if (nr === 1) {
    return (
      <Seite titel={tr('Willkommen', 'Welcome')}>
        <Schritt nr={1} hinweis={tr('Alles lässt sich später in den Einstellungen ändern.', 'You can change everything later in the settings.')} />
        <SprachKarte />
        <Karte titel={tr('Deine Ziele', 'Your goals')} hinweis={tr('Mehrfachauswahl.', 'Choose one or more.')}>
          <Mehrfachauswahl
            optionen={optionen(ZIEL_NAMEN)} werte={e.ziele}
            onChange={(ziele) => { if (ziele.length > 0) void setze({ ziele, zirkelAnteil: zirkelAnteilFuerZiele(ziele) }); }}
          />
        </Karte>
        <Karte titel={tr('Trainingslevel', 'Training level')}>
          <Auswahl optionen={optionen(LEVEL_NAMEN)} wert={e.level} onChange={(level) => void setze({ level })} />
        </Karte>
        <PlatzKarte e={e} />
        <Knopf onClick={weiter}>{tr('Weiter', 'Next')}</Knopf>
      </Seite>
    );
  }

  if (nr === 2) return <WocheUndDauer e={e} zurueck={zurueck!} weiter={weiter} />;

  if (nr === 3) {
    return (
      <OrteBearbeiten z={z} titel={tr('Dein Ort', 'Your location')} zurueck={zurueck} weiter={weiter}
        vorspann={<Schritt nr={3} hinweis={tr('Hake ab, was du hast. Weitere Orte legst du später an.', 'Tick what you have. You can add more locations later.')} />} />
    );
  }

  if (nr === 4) {
    return (
      <Seite titel={tr('Einschränkungen', 'Restrictions')} zurueck={zurueck}>
        <Schritt nr={4} hinweis="Optional." />
        <EinschraenkungenInhalt e={e} />
        <Hinweis>{tr('Lieblingsübungen und Ausschlüsse setzt du jederzeit im Tab Übungen.', 'You can set favourites and exclusions any time in the Exercises tab.')}</Hinweis>
        <Knopf onClick={weiter}>{tr('Weiter', 'Next')}</Knopf>
      </Seite>
    );
  }

  return <TesttagStart z={z} zurueck={zurueck!} />;
}

function WocheUndDauer({ e, zurueck, weiter }: { e: Einstellungen; zurueck: string; weiter: () => void }) {
  const [prioritaeten, setPrioritaeten] = useState(false);
  const { min, max } = PROFIL.einheitenProWoche;
  const dauer = PROFIL.dauerMin;
  const standard = MUSKELN.every((m) => e.prioritaeten[m] === STANDARD_PRIORITAETEN[m]);
  return (
    <Seite titel={tr('Deine Woche', 'Your week')} zurueck={zurueck}>
      <Schritt nr={2} />
      <Karte titel={tr('Übliche Einheiten pro Woche', 'Usual sessions per week')} hinweis={tr('Jede Woche wählst du neu, an welchen Tagen du trainierst.', 'Every week you choose again which days you train.')}>
        <Auswahl
          spalten={6} wert={e.ueblicheEinheiten} onChange={(n) => void setze({ ueblicheEinheiten: n })}
          optionen={Array.from({ length: max - min + 1 }, (_, i) => ({ wert: min + i, text: String(min + i) }))}
        />
      </Karte>
      <Karte titel={tr('Standard-Trainingsdauer', 'Default workout duration')} hinweis={tr('Bauch und Waden kommen zusätzlich dazu.', 'Abs and calves are added on top.')}>
        <Stepper label={tr('Dauer', 'Duration')} wert={e.standardDauerMin} min={dauer.min} max={dauer.max} schritt={dauer.schritt}
          einheit={tr('Min', 'min')} onChange={(standardDauerMin) => void setze({ standardDauerMin })} />
      </Karte>
      <Karte titel={tr('Muskelprioritäten', 'Muscle priorities')}
        hinweis={standard ? tr('Alle Muskelgruppen normal. Passe sie an, wenn dir etwas wichtiger ist.', 'All muscle groups normal. Adjust them if something matters more to you.') : tr('Angepasst.', 'Customised.')}>
        {!prioritaeten && <Knopf art="schlicht" onClick={() => setPrioritaeten(true)}>{tr('Anpassen', 'Adjust')}</Knopf>}
      </Karte>
      {prioritaeten && <PrioritaetenListe e={e} />}
      <Knopf onClick={weiter}>{tr('Weiter', 'Next')}</Knopf>
    </Seite>
  );
}

function TesttagStart({ z, zurueck }: { z: AppZustand; zurueck: string }) {
  const navigate = useNavigate();
  const ort = z.orte.find((o) => o.standard) ?? z.orte[0];
  const jetzt = lokaleZeit();
  const tests = ort ? testtagTests(z, ort.id, jetzt) : [];
  const lasttests = ort ? testtagLasttests(z, ort.id, jetzt) : [];
  const ausfaelle = ort ? testtagAusfaelle(z, ort.id, jetzt) : [];
  const utensilien = [...z.katalog.utensilien, ...z.eigeneUtensilien];
  const ueberspringen = async () => {
    await beendeOnboarding();
    navigate('/', { replace: true });
  };
  return (
    <Seite titel={tr('Testtag', 'Test day')} zurueck={zurueck}>
      <Schritt nr={5} />
      <Karte titel={tr('So findet die App deinen Start', 'How the app finds your starting point')}
        hinweis={tr('Nach kurzem Aufwärmen machst du jeden Test einmal, so viel wie sauber möglich. Danach steht dein erster Plan.', 'After a short warm-up you do each test once, as much as you can with clean form. Then your first plan is ready.')}>
        {tests.length + lasttests.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {tests.map((t) => (
              <li key={t.muster} className="text-basis">
                <span className="font-semibold">{t.uebung.name}</span>
                <span className="text-gedaempft"> · {MUSTER_NAMEN[t.muster]}</span>
              </li>
            ))}
            {lasttests.map((u) => (
              <li key={u.id} className="text-basis">
                <span className="font-semibold">{u.name}</span>
                <span className="text-gedaempft"> {tr('· Gewichtstest', '· Weight test')}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Hinweis>{ort ? tr('An diesem Ort ist kein Test möglich.', 'No test is possible at this location.') : tr('Lege zuerst in Schritt 3 deinen Ort an.', 'First add your location in step 3.')}</Hinweis>
        )}
      </Karte>
      {ort && ausfaelle.length > 0 && (
        <Karte titel={ausfaelle.length === 1 ? tr('Ein Test entfällt', 'One test is left out') : tr(`${ausfaelle.length} Tests entfallen`, `${ausfaelle.length} tests are left out`)}
          hinweis={tr('Fehlende Tests holt die App später nach, sobald sie an deinem Ort möglich sind.', 'The app catches up on missing tests later, as soon as they are possible at your location.')}>
          <ul className="flex flex-col gap-2">
            {ausfaelle.map((a) => (
              <li key={a.muster} className="text-basis">
                <span className="font-semibold">{a.uebung.name}</span>
                <span className="text-gedaempft">
                  {' · '}
                  {a.grund === 'gesperrt'
                    ? tr('durch eine Einschränkung gesperrt', 'blocked by a restriction')
                    : `${tr('fehlt: ', 'missing: ')}${equipmentText(a.uebung.equipment.filter((g) => !g.some((id) => hatUtensil(ort, id))), utensilien)}`}
                </span>
              </li>
            ))}
          </ul>
          {ausfaelle.some((a) => a.grund === 'ausstattung') && (
            <Knopf art="schlicht" onClick={() => navigate('/onboarding/3')}>{tr('Ausstattung ändern', 'Change equipment')}</Knopf>
          )}
        </Karte>
      )}
      {tests.length + lasttests.length > 0 && <Knopf onClick={() => navigate('/testtag')}>{tr('Testtag starten', 'Start test day')}</Knopf>}
      <Knopf art="sekundaer" onClick={() => void ueberspringen()}>{tr('Überspringen', 'Skip')}</Knopf>
      <Hinweis>{tr('Ohne Testtag schätzt die App deinen Start aus dem Level und passt ihn in den ersten zwei Wochen an.', 'Without a test day the app estimates your starting point from your level and adjusts it over the first two weeks.')}</Hinweis>
    </Seite>
  );
}
