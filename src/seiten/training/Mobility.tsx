// Mobility nach „Ruhetag empfohlen“: die Aufwärm-Mobility aller Muster als Ablaufliste, ca. 10 Min.
// Nur zum Mitmachen; nichts wird gespeichert (Entscheidung 20.10.2026).
import { useNavigate } from 'react-router';
import { EINHEIT } from '../../konfiguration';
import { mobilityAlle } from '../../logik/heute';
import { Ablaufliste, Hinweis, Knopf, Laedt, Seite } from '../../ui/bausteine';
import { useZustand } from '../../ui/useZustand';
import { tr } from '../../sprache';

export function MobilitySeite() {
  const navigate = useNavigate();
  const z = useZustand();
  if (!z) return <Laedt />;
  const ort = z.orte.find((o) => o.standard) ?? z.orte[0];
  return (
    <Seite titel="Mobility" zurueck="/">
      <Hinweis>{tr('Etwa', 'About')} {EINHEIT.mobilityMin} {tr('Minuten, in Ruhe und ohne Last.', 'minutes, relaxed and without weight.')}</Hinweis>
      <Ablaufliste zeilen={ort ? mobilityAlle(z, ort) : []} />
      <Knopf onClick={() => navigate('/')}>{tr('Fertig', 'Done')}</Knopf>
    </Seite>
  );
}
