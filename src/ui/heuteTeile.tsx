// Gemeinsame Teile der beiden Heute-Seiten (Trainingsplan und Gezielte Ergänzung).
import { useState } from 'react';
import { tr } from '../sprache';
import { kannTeilen, sichereBackup } from './backupSichern';
import { Knopf } from './bausteine';

export function Titel({ titel, text }: { titel: string; text: string }) {
  return (
    <div className="mt-3 mb-5">
      <h2 className="text-titel font-extrabold">{titel}</h2>
      <p className="mt-1 text-gross text-gedaempft">{text}</p>
    </div>
  );
}

// Wochen-Backup: einmal pro Woche vorgeschlagen; ein Tipp sichert in Drive (Teilen) oder als Datei.
export function WochenBackup() {
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState(false);
  const sichern = async (art: 'teilen' | 'speichern') => {
    setLaeuft(true);
    setFehler(false);
    try {
      await sichereBackup(art);
    } catch {
      setFehler(true);
    }
    setLaeuft(false);
  };
  return (
    <section className="rounded-karte border border-rand bg-flaeche p-5">
      <p className="text-gross font-semibold">{tr('Zeit für dein Wochen-Backup', 'Time for your weekly backup')}</p>
      <p className="mb-4 text-hinweis text-gedaempft">
        {tr('Sichere deine Daten außerhalb der App. Im Teilen-Menü wählst du z. B. Google Drive.', 'Save your data outside the app. In the share menu you can choose Google Drive, for example.')}
      </p>
      <div className="flex flex-col gap-2">
        {kannTeilen() && <Knopf onClick={() => void sichern('teilen')} deaktiviert={laeuft}>{tr('In Drive sichern', 'Save to Drive')}</Knopf>}
        <Knopf art={kannTeilen() ? 'sekundaer' : 'primaer'} onClick={() => void sichern('speichern')} deaktiviert={laeuft}>
          {tr('Auf dem Handy speichern', 'Save on phone')}
        </Knopf>
      </div>
      {fehler && <p role="alert" className="mt-3 text-hinweis font-semibold">{tr('Das Backup hat nicht geklappt. Bitte versuche es noch einmal.', "The backup didn't work. Please try again.")}</p>}
    </section>
  );
}
