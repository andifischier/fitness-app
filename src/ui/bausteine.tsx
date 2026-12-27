// Wiederkehrende Bausteine im Stil der Mockups: Seitenkopf, Karten, Auswahl-Chips, Schalter,
// Eingabefelder und Buttons. Nur Tokens aus „Gestaltung“ (src/index.css).
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from './Icon';
import { aufwaermText } from './texte';
import { tr } from '../sprache';

export function Seite({ titel, zurueck, children }: { titel: string; zurueck?: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-xl px-seite pt-8 pb-10">
      <header className={`flex items-center gap-3 ${zurueck ? 'mb-6' : 'mb-6 pt-4'}`}>
        {zurueck && (
          <Link to={zurueck} state={{ zurueck: true }} aria-label={tr('Zurück', 'Back')} className="-ml-3 flex size-touch items-center justify-center text-text">
            <Icon name="zurueck" />
          </Link>
        )}
        <h1 className={zurueck ? 'text-screen font-extrabold' : 'text-titel font-extrabold'}>{titel}</h1>
      </header>
      <div className="flex flex-col gap-5">{children}</div>
    </main>
  );
}

export function Karte({ titel, hinweis, children }: { titel?: string; hinweis?: ReactNode; children?: ReactNode }) {
  return (
    <section className="rounded-karte border border-rand bg-flaeche p-5">
      {titel && <h2 className="text-gross font-bold">{titel}</h2>}
      {hinweis && <p className="mt-1 text-hinweis text-gedaempft">{hinweis}</p>}
      {children && <div className={titel || hinweis ? 'mt-4' : ''}>{children}</div>}
    </section>
  );
}

export function Hinweis({ children }: { children: ReactNode }) {
  return <p className="text-hinweis text-gedaempft">{children}</p>;
}

// Fehlermeldungen; die Token-Palette hat keine Warnfarbe, daher fett und mit Rand.
export function Fehler({ meldungen }: { meldungen: string[] }) {
  if (meldungen.length === 0) return null;
  return (
    <div role="alert" className="rounded-karte border border-text bg-flaeche px-4 py-3 text-hinweis font-semibold">
      {meldungen.map((m) => <p key={m}>{m}</p>)}
    </div>
  );
}

const chip = (aktiv: boolean) =>
  `min-h-touch rounded-xl border px-3 py-2 text-basis ${
    aktiv ? 'border-akzent bg-akzent-hell font-bold text-akzent' : 'border-rand bg-flaeche text-text'
  }`;

export function Chip({ aktiv, onClick, children, label }: {
  aktiv: boolean; onClick: () => void; children: ReactNode; label?: string;
}) {
  return (
    <button type="button" aria-pressed={aktiv} aria-label={label} onClick={onClick} className={chip(aktiv)}>
      {children}
    </button>
  );
}

// Trainingstage Mo bis So als Chips; Tage vor `ab` sind vorbei und nicht wählbar. Mehr als `max`
// Tage lassen sich nicht wählen.
export function TageWahl({ wert, onChange, ab, max }: {
  wert: readonly number[]; onChange: (tage: number[]) => void; ab: number; max: number;
}) {
  return (
    <div className="grid grid-cols-7 gap-1" role="group" aria-label={tr('Trainingstage', 'Training days')}>
      {[tr('Mo', 'Mon'), tr('Di', 'Tue'), tr('Mi', 'Wed'), tr('Do', 'Thu'), tr('Fr', 'Fri'), tr('Sa', 'Sat'), tr('So', 'Sun')].map((name, tag) => {
        const an = wert.includes(tag);
        const vorbei = tag < ab;
        return (
          <button key={tag} type="button" aria-pressed={an} disabled={vorbei || (!an && wert.length >= max)}
            onClick={() => onChange(an ? wert.filter((t) => t !== tag) : [...wert, tag].sort((a, b) => a - b))}
            className={`${chip(an)} !px-0 disabled:opacity-40`}>
            {name}
          </button>
        );
      })}
    </div>
  );
}

// Einfachauswahl als Chips; spalten = 0 lässt die Chips umbrechen.
export function Auswahl<T extends string | number>({ optionen, wert, onChange, spalten = 0 }: {
  optionen: readonly { wert: T; text: string }[]; wert: T; onChange: (w: T) => void; spalten?: number;
}) {
  return (
    <div
      role="radiogroup"
      className={spalten > 0 ? 'grid gap-2' : 'flex flex-wrap gap-2'}
      style={spalten > 0 ? { gridTemplateColumns: `repeat(${spalten}, minmax(0, 1fr))` } : undefined}
    >
      {optionen.map((o) => (
        <button
          key={String(o.wert)} type="button" role="radio" aria-checked={o.wert === wert}
          onClick={() => onChange(o.wert)} className={chip(o.wert === wert)}
        >
          {o.text}
        </button>
      ))}
    </div>
  );
}

export function Mehrfachauswahl<T extends string>({ optionen, werte, onChange }: {
  optionen: readonly { wert: T; text: string }[]; werte: readonly T[]; onChange: (w: T[]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {optionen.map((o) => {
        const an = werte.includes(o.wert);
        return (
          <Chip key={o.wert} aktiv={an} onClick={() => onChange(an ? werte.filter((w) => w !== o.wert) : [...werte, o.wert])}>
            {o.text}
          </Chip>
        );
      })}
    </div>
  );
}

export function Haekchen({ an }: { an: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex size-[26px] shrink-0 items-center justify-center rounded-md border ${
        an ? 'border-akzent bg-akzent text-flaeche' : 'border-gedaempft bg-flaeche'
      }`}
    >
      {an && <Icon name="haken" groesse={18} />}
    </span>
  );
}

export function Schalter({ an, onChange, titel, hinweis }: {
  an: boolean; onChange: (an: boolean) => void; titel: string; hinweis?: string;
}) {
  return (
    <button type="button" role="switch" aria-checked={an} onClick={() => onChange(!an)}
      className="flex min-h-touch w-full items-center justify-between gap-4 text-left">
      <span>
        <span className="block text-basis font-semibold">{titel}</span>
        {hinweis && <span className="block text-hinweis text-gedaempft">{hinweis}</span>}
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${an ? 'bg-akzent' : 'bg-rand'}`}>
        <span className={`absolute top-1 size-5 rounded-full bg-flaeche transition-all ${an ? 'left-6' : 'left-1'}`} />
      </span>
    </button>
  );
}

// Plus-Minus-Feld für ganze Zahlen in festen Schritten
export function Stepper({ wert, min, max, schritt = 1, einheit, onChange, label }: {
  wert: number; min: number; max: number; schritt?: number; einheit?: string; onChange: (w: number) => void; label: string;
}) {
  const knopf = 'flex size-touch items-center justify-center rounded-xl border border-rand bg-flaeche text-akzent disabled:text-rand';
  return (
    <div className="flex items-center gap-3" role="group" aria-label={label}>
      <button type="button" className={knopf} disabled={wert - schritt < min} onClick={() => onChange(wert - schritt)}
        aria-label={tr(`${label} verringern`, `Decrease ${label}`)}>
        <span aria-hidden="true" className="text-screen font-bold">−</span>
      </button>
      <span className="min-w-20 text-center text-gross font-bold">{wert}{einheit ? ` ${einheit}` : ''}</span>
      <button type="button" className={knopf} disabled={wert + schritt > max} onClick={() => onChange(wert + schritt)}
        aria-label={tr(`${label} erhöhen`, `Increase ${label}`)}>
        <Icon name="plus" groesse={20} />
      </button>
    </div>
  );
}

const feld = 'min-h-touch w-full rounded-xl border border-rand bg-flaeche px-4 py-2 text-gross outline-none focus:border-akzent';

export function Textfeld({ label, wert, onChange, platzhalter, typ = 'text' }: {
  label: string; wert: string; onChange: (w: string) => void; platzhalter?: string; typ?: 'text' | 'url' | 'search' | 'date';
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-hinweis text-gedaempft">{label}</span>
      <input type={typ} className={feld} value={wert} placeholder={platzhalter} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

// Zahlenfeld mit Dezimalkomma: hält den getippten Text und meldet ihn bei jeder Änderung.
export function Zahlenfeld({ label, start, onText }: { label: string; start: string; onText: (text: string) => void }) {
  const [text, setText] = useState(start);
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-hinweis text-gedaempft">{label}</span>
      <input
        inputMode="decimal" className={feld} value={text}
        onChange={(e) => { setText(e.target.value); onText(e.target.value); }}
      />
    </label>
  );
}

export function Knopf({ art = 'primaer', onClick, children, deaktiviert = false, typ = 'button' }: {
  art?: 'primaer' | 'sekundaer' | 'schlicht'; onClick?: () => void; children: ReactNode; deaktiviert?: boolean; typ?: 'button' | 'submit';
}) {
  const stil = {
    primaer: 'min-h-primaer w-full rounded-karte bg-akzent px-5 text-gross font-bold text-flaeche',
    sekundaer: 'min-h-primaer w-full rounded-karte border border-rand bg-flaeche px-5 text-gross font-semibold text-text',
    schlicht: 'min-h-touch px-2 text-basis font-semibold text-akzent',
  }[art];
  return (
    <button type={typ} onClick={onClick} disabled={deaktiviert} className={`${stil} disabled:opacity-50`}>
      {children}
    </button>
  );
}

// Zeile einer Liste, die zu einer Unterseite führt
export function Zeile({ zu, titel, wert }: { zu: string; titel: string; wert?: string }) {
  return (
    <Link to={zu} className="flex min-h-[60px] items-center gap-3 border-b border-linie py-3 last:border-b-0">
      <span className="flex-1">
        <span className="block text-gross font-semibold">{titel}</span>
        {wert && <span className="block text-hinweis text-gedaempft">{wert}</span>}
      </span>
      <span className="text-gedaempft"><Icon name="weiter" groesse={20} /></span>
    </Link>
  );
}

// Vorgegebene Liste (Mobility, Abkühlen); nichts zum Abhaken (Entscheidung 29.10.2026: weniger Tippen).
export function Ablaufliste({ zeilen }: { zeilen: string[] }) {
  return (
    <ul className="rounded-karte border border-rand bg-flaeche px-5">
      {zeilen.map((zeile, i) => (
        <li key={i} className="flex min-h-[56px] items-center border-b border-linie py-3 text-basis last:border-b-0">{aufwaermText(zeile)}</li>
      ))}
    </ul>
  );
}

export function Laedt() {
  return <main className="mx-auto max-w-xl px-seite pt-12 text-gedaempft">{tr('Lädt …', 'Loading …')}</main>;
}

// Bewertung in drei Stufen (Entscheidung 03.12.2026, ersetzt 1 bis 5 Sterne): Gern, Selten, Nie. Ein zweiter
// Tipp auf die gewählte Stufe nimmt die Bewertung zurück (dann normal).
export const GEFALLEN_STUFEN = [
  { wert: 'gern', text: tr('Gern', 'Often') }, { wert: 'selten', text: tr('Selten', 'Rarely') }, { wert: 'nie', text: tr('Nie', 'Never') },
] as const;
export function Gefallenwahl({ wert, onChange, label }: {
  wert?: 'gern' | 'selten' | 'nie'; onChange: (wert: 'gern' | 'selten' | 'nie' | undefined) => void; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-3 gap-2">
      {GEFALLEN_STUFEN.map((s) => (
        <button key={s.wert} type="button" role="radio" aria-checked={wert === s.wert}
          onClick={() => onChange(wert === s.wert ? undefined : s.wert)}
          className={`min-h-touch rounded-xl px-2 text-basis ${wert === s.wert
            ? 'border-2 border-akzent bg-akzent-hell font-bold text-akzent' : 'border border-rand bg-flaeche font-semibold'}`}>
          {s.text}
        </button>
      ))}
    </div>
  );
}
