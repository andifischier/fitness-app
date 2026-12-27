import { useState } from 'react';
import { SPERREN_NACH_REGION } from '../../konfiguration';
import { aendereEinstellungen } from '../../daten/speichern';
import { lokaleZeit } from '../../daten/zeit';
import { mitEinschraenkung, ohneEinschraenkung, sperreAktiv, type Einschraenkung } from '../../logik/einstellungen';
import { MUSTER_IDS, type Einstellungen } from '../../logik/typen';
import { Auswahl, Hinweis, Karte, Knopf, Laedt, Seite, Textfeld } from '../../ui/bausteine';
import { datumText, MUSTER_NAMEN, REGION_NAMEN } from '../../ui/texte';
import { einstellungenAus, useZustand } from '../../ui/useZustand';
import { tr } from '../../sprache';

const REGIONEN = Object.keys(SPERREN_NACH_REGION).map((wert) => ({ wert, text: REGION_NAMEN[wert] ?? wert }));
// Kondition läuft nur in Zirkeln und im Aufwärmen; sperrbar sind die Trainingsmuster.
const MUSTER = MUSTER_IDS.filter((m) => m !== 'Kondition').map((wert) => ({ wert: wert as string, text: MUSTER_NAMEN[wert] }));

function name(s: Einschraenkung): string {
  return s.typ === 'region' ? REGION_NAMEN[s.wert] ?? s.wert : MUSTER_NAMEN[s.wert as keyof typeof MUSTER_NAMEN] ?? s.wert;
}

export function EinschraenkungenSeite() {
  const z = useZustand();
  if (!z) return <Laedt />;
  return (
    <Seite titel={tr('Einschränkungen', 'Restrictions')} zurueck="/einstellungen">
      <EinschraenkungenInhalt e={einstellungenAus(z)} />
    </Seite>
  );
}

// Liste der Sperren und Formular für neue; auch im Onboarding genutzt.
export function EinschraenkungenInhalt({ e }: { e: Einstellungen }) {
  const [typ, setTyp] = useState<Einschraenkung['typ']>('region');
  const [wert, setWert] = useState<string>(REGIONEN[0]!.wert);
  const [bis, setBis] = useState('');
  const jetzt = lokaleZeit();

  const waehleTyp = (t: Einschraenkung['typ']) => {
    setTyp(t);
    setWert((t === 'region' ? REGIONEN : MUSTER)[0]!.wert);
  };
  const hinzufuegen = () => {
    void aendereEinstellungen((alt) => mitEinschraenkung(alt, { typ, wert, ...(bis ? { bis } : {}) }));
    setBis('');
  };

  return (
    <>
      <Hinweis>
        {tr('Gesperrte Übungen tauchen weder im Plan noch beim Tauschen auf. Das ausfallende Volumen wird nicht auf andere Muskeln verteilt.', 'Blocked exercises appear neither in your plan nor when swapping. The missing volume is not moved to other muscles.')}
      </Hinweis>
      {e.einschraenkungen.length > 0 && (
        <Karte titel={tr('Deine Sperren', 'Your restrictions')}>
          <ul>
            {e.einschraenkungen.map((s) => (
              <li key={s.id} className="flex items-center gap-3 border-b border-linie py-3 last:border-b-0">
                <span className="flex-1">
                  <span className="block text-basis font-semibold">{name(s)}</span>
                  <span className="block text-hinweis text-gedaempft">
                    {s.typ === 'region' ? tr('Körperregion', 'Body region') : tr('Bewegungsmuster', 'Movement pattern')}
                    {' · '}
                    {s.bis ? tr(`bis ${datumText(s.bis)}`, `until ${datumText(s.bis)}`) : tr('ohne Enddatum', 'no end date')}
                    {!sperreAktiv(s, jetzt) && tr(' · abgelaufen', ' · expired')}
                  </span>
                </span>
                <Knopf art="schlicht" onClick={() => void aendereEinstellungen((alt) => ohneEinschraenkung(alt, s.id))}>
                  {tr('Entfernen', 'Remove')}
                </Knopf>
              </li>
            ))}
          </ul>
        </Karte>
      )}
      <Karte titel={tr('Neue Sperre', 'New restriction')}>
        <div className="flex flex-col gap-4">
          <Auswahl spalten={2} wert={typ} onChange={waehleTyp}
            optionen={[{ wert: 'region', text: tr('Körperregion', 'Body region') }, { wert: 'muster', text: tr('Bewegungsmuster', 'Movement pattern') }]} />
          <Auswahl wert={wert} onChange={setWert} optionen={typ === 'region' ? REGIONEN : MUSTER} />
          <Textfeld typ="date" label={tr('Enddatum (optional, gilt einschließlich)', 'End date (optional, inclusive)')} wert={bis} onChange={setBis} />
          <Knopf onClick={hinzufuegen}>{tr('Sperre hinzufügen', 'Add restriction')}</Knopf>
        </div>
      </Karte>
    </>
  );
}
