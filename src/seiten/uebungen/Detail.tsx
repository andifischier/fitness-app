// Eine Übung: Angaben, Video, „Dein Verlauf“ (Entscheidung 21.10.2026), eigener Video-Link, Favorit
// und Ausschluss; eigene Übungen bearbeiten oder löschen (nur, solange sie nie trainiert wurden).
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { aendereEinstellungen, loescheEigeneUebung, speichereBewertung, speichereEigeneUebung } from '../../daten/speichern';
import { lokaleZeit } from '../../daten/zeit';
import {
  alleUtensilien, eigenerLinkVon, istVideoLink, mitAusschluss, mitFavorit, mitVideoLink, uebungGenutzt, videoLinkVon,
} from '../../logik/einstellungen';
import { uebungVerlauf } from '../../logik/fortschritt';
import { BEWERTUNG } from '../../konfiguration';
import { gefallenVon, uebungVon } from '../../logik/verlauf';
import type { AppZustand, Uebung } from '../../logik/typen';
import { Fehler, Hinweis, Karte, Knopf, Gefallenwahl, Laedt, Schalter, Seite, Textfeld } from '../../ui/bausteine';
import { Technik } from '../../ui/technik';
import { datumText, einheitWort, equipmentText, LASTTYP_NAMEN, lastText, MUSKEL_NAMEN, MUSTER_NAMEN, saetzeMitLast } from '../../ui/texte';
import { einstellungenAus, useZustand } from '../../ui/useZustand';
import { tr } from '../../sprache';

export function UebungSeite() {
  const z = useZustand();
  const { id = '' } = useParams();
  const [parameter] = useSearchParams();
  if (!z) return <Laedt />;
  const zurueck = `/uebungen${parameter.get('zurueck') ? `?${parameter.get('zurueck')}` : ''}`;
  const u = uebungVon(z, id);
  if (!u) {
    return <Seite titel={tr('Übung', 'Exercise')} zurueck={zurueck}><Hinweis>{tr('Diese Übung gibt es nicht mehr.', 'This exercise no longer exists.')}</Hinweis></Seite>;
  }
  return <UebungAnsicht key={u.id} z={z} u={u} zurueck={zurueck} />;
}

function Angabe({ titel, wert }: { titel: string; wert: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-linie py-2 last:border-b-0">
      <span className="text-hinweis text-gedaempft">{titel}</span>
      <span className="text-right text-basis">{wert}</span>
    </div>
  );
}

function UebungAnsicht({ z, u, zurueck }: { z: AppZustand; u: Uebung; zurueck: string }) {
  const navigate = useNavigate();
  const e = einstellungenAus(z);
  const eigenerLink = eigenerLinkVon(e, u);
  const [link, setLink] = useState(eigenerLink ?? '');
  const [linkFehler, setLinkFehler] = useState<string>();
  const [linkMeldung, setLinkMeldung] = useState<string>();
  const favorit = e.favoriten.includes(u.id);
  const ausgeschlossen = e.ausgeschlossen.includes(u.id);
  const eigene = u.herkunft === 'eigene';
  const genutzt = uebungGenutzt(z, u.id);
  const muskeln = (liste: Uebung['primaer']) => (liste.length === 0 ? tr('keine', 'none') : liste.map((m) => MUSKEL_NAMEN[m]).join(', '));

  const speichereLink = async (neu: string | undefined) => {
    if (neu !== undefined && !istVideoLink(neu)) {
      setLinkFehler(tr('Der Video-Link muss mit https:// beginnen.', 'The video link must start with https://.'));
      return;
    }
    setLinkFehler(undefined);
    if (eigene) {
      const { eigenerVideoLink: _, ...rest } = u;
      await speichereEigeneUebung(neu ? { ...rest, eigenerVideoLink: neu.trim() } : rest);
    } else {
      await aendereEinstellungen((alt) => mitVideoLink(alt, u.id, neu));
    }
    if (neu === undefined) setLink('');
    setLinkMeldung(neu ? tr('Video-Link gespeichert.', 'Video link saved.') : tr('Video-Link entfernt.', 'Video link removed.'));
  };
  const loeschen = async () => {
    if (!window.confirm(tr(`Übung „${u.name}“ löschen?`, `Delete exercise “${u.name}”?`))) return;
    if (await loescheEigeneUebung(u.id)) navigate(zurueck, { replace: true });
  };

  return (
    <Seite titel={u.name} zurueck={zurueck}>
      <Karte>
        <Angabe titel={tr('Muster', 'Movement pattern')} wert={MUSTER_NAMEN[u.muster]} />
        <Angabe titel={tr('Hauptmuskeln', 'Main muscles')} wert={muskeln(u.primaer)} />
        <Angabe titel={tr('Mitbeteiligt', 'Also involved')} wert={muskeln(u.sekundaer)} />
        <Angabe titel={tr('Schwierigkeit', 'Difficulty')} wert={tr(`Stufe ${String(u.stufe).replace('.', ',')} von 10`, `Level ${String(u.stufe).replace('.', ',')} of 10`)} />
        <Angabe titel="Equipment" wert={equipmentText(u.equipment, alleUtensilien(z))} />
        <Angabe titel={tr('Belastung', 'Load')} wert={`${LASTTYP_NAMEN[u.lasttyp]}${u.unterstuetzend ? tr(', Band unterstützt', ', band-assisted') : ''}`} />
        <Angabe titel={tr('Bereich', 'Range')} wert={tr(`${u.bereich.von} bis ${u.bereich.bis} ${einheitWort(u.bereich.einheit)}`, `${u.bereich.von} to ${u.bereich.bis} ${einheitWort(u.bereich.einheit)}`)} />
        <Angabe titel={tr('Für Zirkel', 'For circuits')} wert={u.zirkelGeeignet ? tr('geeignet', 'suitable') : tr('nicht geeignet', 'not suitable')} />
        {eigene && <Angabe titel={tr('Herkunft', 'Origin')} wert={tr('Eigene Übung', 'Custom exercise')} />}
      </Karte>

      <Karte titel={tr("So geht's", 'How to do it')}>
        <Technik key={`${u.id}|${videoLinkVon(e, u)}`} e={e} u={u} offen />
      </Karte>

      <DeinVerlauf z={z} u={u} />

      <Karte titel={tr('Eigenes Video', 'Your own video')}>
        <div className="flex flex-col gap-3">
          <Textfeld typ="url" label={tr('Eigener Video-Link', 'Your own video link')} wert={link} platzhalter="https://…"
            onChange={(t) => { setLink(t); setLinkMeldung(undefined); }} />
          <Hinweis>{tr('Ein eigener YouTube-Link wird hier abgespielt. Ohne eigenen Link gilt das Video aus der App, sonst eine YouTube-Suche.', "Your own YouTube link plays here. Without one, the app's video is used, otherwise a YouTube search.")}</Hinweis>
          {linkFehler && <Fehler meldungen={[linkFehler]} />}
          {linkMeldung && <p role="status" className="text-hinweis font-semibold text-akzent">{linkMeldung}</p>}
          <div className="flex gap-3">
            <Knopf art="sekundaer" deaktiviert={link.trim() === '' || link.trim() === eigenerLink}
              onClick={() => void speichereLink(link)}>{tr('Link speichern', 'Save link')}</Knopf>
            {eigenerLink && <Knopf art="sekundaer" onClick={() => void speichereLink(undefined)}>{tr('Link entfernen', 'Remove link')}</Knopf>}
          </div>
        </div>
      </Karte>

      <Karte titel={tr('Wie gern machst du sie?', 'How much do you like it?')} hinweis={tr('Gern: kommt öfter dran. Selten: nur ab und zu als Abwechslung. Nie: wird ersetzt, wenn es eine ähnlich schwere Alternative gibt.', 'Often: comes up more. Rarely: only now and then for variety. Never: is replaced if there is a similarly hard alternative.')}>
        <Gefallenwahl label={tr(`Bewertung ${u.name}`, `Rating ${u.name}`)} wert={gefallenVon(e, u.id)}
          onChange={(g) => void speichereBewertung(u.id, g ? BEWERTUNG.stufen[g] : undefined, lokaleZeit())} />
      </Karte>

      <Karte>
        <Schalter titel={tr('Favorit', 'Favourite')} hinweis={tr('Wird bei der Auswahl bevorzugt.', 'Preferred when choosing exercises.')} an={favorit}
          onChange={(an) => void aendereEinstellungen((alt) => mitFavorit(alt, u.id, an))} />
        <div className="mt-3">
          <Schalter titel={tr('Ausschließen', 'Exclude')} hinweis={tr('Wird nie vorgeschlagen.', 'Never suggested.')} an={ausgeschlossen}
            onChange={(an) => void aendereEinstellungen((alt) => mitAusschluss(alt, u.id, an))} />
        </div>
      </Karte>

      {eigene && (
        <Link to={`/uebungen/${encodeURIComponent(u.id)}/bearbeiten`}
          className="flex min-h-primaer items-center justify-center rounded-karte border border-rand bg-flaeche text-gross font-semibold">
          {tr('Bearbeiten', 'Edit')}
        </Link>
      )}
      <Link to={`/uebungen/neu/${encodeURIComponent(u.id)}`}
        className="flex min-h-touch items-center justify-center text-basis font-semibold text-akzent">
        {tr('Als Vorlage für eigene Übung', 'Use as template for a custom exercise')}
      </Link>
      {eigene && (genutzt
        ? <Hinweis>{tr('Mit dieser Übung hast du schon trainiert, daher bleibt sie im Verlauf. Du kannst sie ausschließen.', 'You have already trained with this exercise, so it stays in your history. You can exclude it.')}</Hinweis>
        : <Knopf art="sekundaer" onClick={() => void loeschen()}>{tr('Übung löschen', 'Delete exercise')}</Knopf>)}
    </Seite>
  );
}

// Die letzten Einheiten mit dieser Übung und das nächste Ziel; ohne Training damit nichts.
function DeinVerlauf({ z, u }: { z: AppZustand; u: Uebung }) {
  const { sitzungen, naechstes } = uebungVerlauf(z, u.id);
  if (sitzungen.length === 0) return null;
  const ziel = naechstes && [tr(`Ziel ${naechstes.zielWdh}${u.bereich.einheit === 'Sek.' ? ' Sek.' : ''} im ersten Satz`, `Target ${naechstes.zielWdh}${u.bereich.einheit === 'Sek.' ? ' sec' : ''} in the first set`), lastText(u, naechstes)]
    .filter(Boolean).join(' · ');
  return (
    <Karte titel={tr('Dein Verlauf', 'Your history')}>
      <ul>
        {sitzungen.map((s, i) => (
          <li key={`${s.datum}-${i}`} className="flex justify-between gap-4 border-b border-linie py-2 last:border-b-0">
            <span className="shrink-0 text-hinweis text-gedaempft">{datumText(s.datum)}</span>
            <span className="text-right text-basis">{saetzeMitLast(u, s.saetze)}</span>
          </li>
        ))}
      </ul>
      {ziel && <p className="mt-3 text-basis font-semibold">{tr('Nächstes Mal:', 'Next time:')} {ziel}</p>}
    </Karte>
  );
}
