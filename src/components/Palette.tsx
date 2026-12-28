import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Dialog } from './Dialog';
import { Glide } from './ui';

export type Command = { id: string; group: string; label: string; words?: string; run: () => void; blocked?: string };

export function Palette({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const results = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return commands.filter(command => {
      const text = `${command.label} ${command.group} ${command.words ?? ''}`.toLowerCase();
      return terms.every(term => text.includes(term));
    });
  }, [commands, query]);
  const selected = Math.min(index, Math.max(0, results.length - 1));

  return <Dialog title="Search commands" className="palette" hideHeader onClose={onClose}>{close => {
    const choose = (command?: Command) => {
      if (!command || command.blocked) return;
      close();
      // Let the palette leave first, so a command that opens a dialog lands on a clear screen.
      window.setTimeout(command.run, 120);
    };
    const move = (step: number) => {
      if (!results.length) return;
      const next = (selected + step + results.length) % results.length;
      setIndex(next);
      window.requestAnimationFrame(() => document.getElementById(`cmd-${next}`)?.scrollIntoView({ block: 'nearest' }));
    };
    return <>
      <div className="palette-input"><Search size={18} /><input autoFocus role="combobox" aria-expanded="true" aria-controls="cmd-list" aria-activedescendant={results.length ? `cmd-${selected}` : undefined} aria-label="Search commands" placeholder="Type a command or a scene name" value={query}
        onChange={event => { setQuery(event.target.value); setIndex(0); }}
        onKeyDown={event => {
          if (event.key === 'ArrowDown') { event.preventDefault(); move(1); }
          else if (event.key === 'ArrowUp') { event.preventDefault(); move(-1); }
          else if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); choose(results[selected]); }
        }} /><kbd>Esc</kbd></div>
      <div className="palette-list" id="cmd-list" role="listbox" aria-label="Commands">
        <Glide className="palette-marker" />
        {results.map((command, position) => <div key={command.id} role="presentation">
          {(position === 0 || results[position - 1].group !== command.group) && <h3 role="presentation">{command.group}</h3>}
          <div id={`cmd-${position}`} role="option" aria-selected={position === selected} aria-disabled={Boolean(command.blocked)} className="palette-item" data-on={position === selected} onPointerMove={() => { if (position !== selected) setIndex(position); }} onClick={() => choose(command)}><span>{command.label}</span>{command.blocked && <small>{command.blocked}</small>}</div>
        </div>)}
        {!results.length && <p className="hint">Nothing matches “{query}”. Try a page, a scene or a source name.</p>}
      </div>
    </>;
  }}</Dialog>;
}
