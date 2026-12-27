import { useRef, useState } from 'react';
import { importiere, pruefeBackup, type BackupZusammenfassung } from '../../daten/backup';
import { kannTeilen, sichereBackup } from '../../ui/backupSichern';
import { Fehler, Hinweis, Karte, Knopf, Laedt, Seite } from '../../ui/bausteine';
import { datumText } from '../../ui/texte';
import { einstellungenAus, useZustand } from '../../ui/useZustand';
import { tr } from '../../sprache';

const einheitenText = (n: number) => (n === 1 ? tr('1 Einheit', '1 session') : tr(`${n} Einheiten`, `${n} sessions`));

export function BackupSeite() {
  const z = useZustand();
  const eingabe = useRef<HTMLInputElement>(null);
  const [datei, setDatei] = useState<File>();
  const [vorschau, setVorschau] = useState<BackupZusammenfassung>();
  const [fehler, setFehler] = useState<string>();
  const [meldung, setMeldung] = useState<string>();
  if (!z) return <Laedt />;
  const e = einstellungenAus(z);

  const exportieren = async (art: 'teilen' | 'speichern') => {
    setFehler(undefined);
    setMeldung(undefined);
    const ergebnis = await sichereBackup(art);
    if (ergebnis === 'geteilt') setMeldung(tr('Backup gesichert.', 'Backup saved.'));
    if (ergebnis === 'gespeichert') setMeldung(tr('Backup im Download-Ordner gespeichert. Am sichersten ist eine Kopie außerhalb des Handys, z. B. in Google Drive.', 'Backup saved in the download folder. It is safest to keep a copy outside your phone, e.g. in Google Drive.'));
  };

  const gewaehlt = async (f: File | undefined) => {
    setFehler(undefined);
    setMeldung(undefined);
    setVorschau(undefined);
    if (!f) return;
    const pruefung = await pruefeBackup(f);
    if (!pruefung.ok) {
      setFehler(pruefung.fehler);
      return;
    }
    setDatei(f);
    setVorschau(pruefung.zusammenfassung);
  };

  const ersetzen = async () => {
    if (!datei) return;
    const ergebnis = await importiere(datei);
    setVorschau(undefined);
    setDatei(undefined);
    if (ergebnis.ok) setMeldung(tr('Backup eingelesen. Alle Daten sind wiederhergestellt.', 'Backup restored. All your data is back.'));
    else setFehler(ergebnis.fehler);
  };

  return (
    <Seite titel="Backup" zurueck="/einstellungen">
      <Karte titel={tr('Backup speichern', 'Save backup')}
        hinweis={e.letztesBackup ? tr(`Letztes Backup: ${datumText(e.letztesBackup)}`, `Last backup: ${datumText(e.letztesBackup)}`) : tr('Noch kein Backup gespeichert.', 'No backup saved yet.')}>
        <div className="flex flex-col gap-3">
          <Hinweis>{tr('Sichert alle deine Daten als Datei. Heute schlägt das jede Woche vor.', 'Saves all your data as a file. Today suggests this every week.')}</Hinweis>
          {kannTeilen() && <Knopf onClick={() => void exportieren('teilen')}>{tr('In Drive sichern', 'Save to Drive')}</Knopf>}
          <Knopf art={kannTeilen() ? 'sekundaer' : 'primaer'} onClick={() => void exportieren('speichern')}>{tr('Auf dem Handy speichern', 'Save on phone')}</Knopf>
        </div>
      </Karte>
      <Karte titel={tr('Backup einlesen', 'Restore backup')} hinweis={tr('Ersetzt alle Daten in der App durch die Daten aus der Datei.', 'Replaces all data in the app with the data from the file.')}>
        <input ref={eingabe} type="file" accept="application/json,.json,text/plain,.txt" className="hidden"
          onChange={(ev) => { void gewaehlt(ev.target.files?.[0]); ev.target.value = ''; }} />
        {!vorschau && <Knopf art="sekundaer" onClick={() => eingabe.current?.click()}>{tr('Datei auswählen', 'Choose file')}</Knopf>}
        {vorschau && (
          <div className="flex flex-col gap-3">
            <p className="text-basis">
              {tr('Backup vom', 'Backup from')} {datumText(vorschau.exportiertAm)} {tr('mit', 'with')} {einheitenText(vorschau.einheiten)}
              {vorschau.von && vorschau.bis && tr(` (${datumText(vorschau.von)} bis ${datumText(vorschau.bis)})`, ` (${datumText(vorschau.von)} to ${datumText(vorschau.bis)})`)}.
            </p>
            <p className="text-basis font-semibold">{tr('Alle aktuellen Daten werden ersetzt.', 'All current data will be replaced.')}</p>
            <Knopf onClick={() => void ersetzen()}>{tr('Daten ersetzen', 'Replace data')}</Knopf>
            <Knopf art="sekundaer" onClick={() => { setVorschau(undefined); setDatei(undefined); }}>{tr('Abbrechen', 'Cancel')}</Knopf>
          </div>
        )}
      </Karte>
      {fehler && <Fehler meldungen={[fehler]} />}
      {meldung && <p role="status" className="text-basis font-semibold text-akzent">{meldung}</p>}
    </Seite>
  );
}
