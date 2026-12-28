import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

/** Native modal dialog: the browser handles focus trapping, Escape and focus return. */
export function Dialog({ title, onClose, children, className = '', hideHeader = false }: { title: string; onClose: () => void; children: (close: () => void) => ReactNode; className?: string; hideHeader?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const closing = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  function close() {
    const dialog = ref.current;
    if (!dialog || closing.current) return;
    closing.current = true;
    dialog.classList.add('is-closing');
    window.setTimeout(() => { dialog.close(); onClose(); }, 110);
  }

  return <dialog ref={ref} className={`dialog ${className}`} aria-label={title}
    onCancel={event => { event.preventDefault(); close(); }}
    onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="dialog-body">
      {!hideHeader && <header className="dialog-head"><h2>{title}</h2><button type="button" className="icon-btn" aria-label="Close" onClick={close}><X size={18} /></button></header>}
      {children(close)}
    </div>
  </dialog>;
}

export type Confirmation = { title: string; body: string; action: string; onConfirm: () => void };
export function ConfirmDialog({ title, body, action, onConfirm, onClose }: Confirmation & { onClose: () => void }) {
  return <Dialog title={title} onClose={onClose} className="dialog-small">
    {close => <>
      <p>{body}</p>
      <div className="actions actions-end">
        <button type="button" className="btn" autoFocus onClick={close}>Cancel</button>
        <button type="button" className="btn btn-danger" onClick={() => { onConfirm(); close(); }}>{action}</button>
      </div>
    </>}
  </Dialog>;
}
