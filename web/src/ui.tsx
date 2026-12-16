import { useEffect, useState, type ReactNode } from 'react';
import { FLAG, fmt } from './data';

export function useHashRoute(): string[] {
  const read = () => (window.location.hash.replace(/^#\/?/, '') || '').split('?')[0].split('/').filter(Boolean).map(decodeURIComponent);
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => { setRoute(read()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function queryParam(name: string): string | null {
  const q = window.location.hash.split('?')[1];
  return q ? new URLSearchParams(q).get(name) : null;
}

export function Kpi({ label, value, note, tone }: { label: string; value: ReactNode; note?: ReactNode; tone?: 'alert' | 'good' }) {
  return (
    <div className={`panel kpi ${tone ?? ''}`}>
      <div className="label">{label}</div>
      <div className="value num">{value}</div>
      {note && <div className="note">{note}</div>}
    </div>
  );
}

export function Badge({ children, tone, title }: { children: ReactNode; tone?: 'good' | 'warn' | 'bad' | 'accent' | 'violet'; title?: string }) {
  return <span className={`badge ${tone ?? ''}`} title={title}>{children}</span>;
}

/** Where a label's count comes from, and whether the workbench semantic search can see it. */
export function LabelFlags({ flags }: { flags: number }) {
  return (
    <span className="row" style={{ gap: 6, display: 'inline-flex' }}>
      {!(flags & FLAG.indexed) && <Badge tone="bad" title="Not in the workbench semantic index (generated 2026-10-10), so semantic task search can never return it">not in semantic index</Badge>}
      {!(flags & FLAG.live) && <Badge title="Count from the semantic index (October); the label was not in the live snapshot">Oct count</Badge>}
    </span>
  );
}

export function Spinner({ text }: { text: string }) {
  return <div className="status"><span className="spinner" aria-hidden />{text}</div>;
}

let toastTimer: number | undefined;
export function toast(text: string) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.style.display = 'block';
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { el!.style.display = 'none'; }, 2200);
}

export function CopyButton({ text, label, done }: { text: string; label: string; done: string }) {
  return (
    <button
      type="button"
      onClick={async () => {
        try { await navigator.clipboard.writeText(text); toast(done); } catch { toast('Copy failed; your browser blocked clipboard access'); }
      }}
    >{label}</button>
  );
}

export function Bar({ parts }: { parts: { value: number; color: string; label: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <div>
      <div className="bar" role="img" aria-label={parts.map((p) => `${p.label} ${fmt(p.value)}`).join(', ')}>
        {parts.map((p) => <span key={p.label} style={{ width: `${(100 * p.value) / total}%`, background: p.color }} />)}
      </div>
      <div className="legend">
        {parts.map((p) => <span key={p.label}><i style={{ background: p.color }} />{p.label} <b className="num">{fmt(p.value)}</b></span>)}
      </div>
    </div>
  );
}

export function download(name: string, text: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A 0 to 1 share drawn as a filled track with its percentage. */
export function Meter({ value, color, label }: { value: number; color: string; label: string }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '170px 1fr 56px', gap: 10, alignItems: 'center' }}>
      <span className="small muted">{label}</span>
      <div className="bar" role="img" aria-label={`${label} ${(100 * v).toFixed(1)}%`}><span style={{ width: `${100 * v}%`, background: color }} /></div>
      <b className="num" style={{ textAlign: 'right' }}>{(100 * v).toFixed(1)}%</b>
    </div>
  );
}
