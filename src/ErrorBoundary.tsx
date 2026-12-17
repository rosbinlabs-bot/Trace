import React from 'react';
import { reportError } from './errorLog';

// Catches a screen that crashes while rendering so the person sees a calm message with a way out
// instead of a blank page, and reports it to the Error Log (Administration -> Error Log, Super Admin).
export default class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { err: any }> {
  state = { err: null as any };
  static getDerivedStateFromError(err: any) { return { err }; }
  componentDidCatch(err: any) {
    // A tab left open across a deploy asks for a script file that no longer exists (the host answers with an HTML page).
    // Reload once to pick up the new build; the guard stops it looping if the problem is something else.
    const msg = String((err && (err.message || err)) || '');
    if (/not a valid JavaScript MIME type|Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|error loading dynamically imported module/i.test(msg)) {
      try {
        const last = Number(sessionStorage.getItem('trace-chunk-reload') || 0);
        if (Date.now() - last > 30000) { sessionStorage.setItem('trace-chunk-reload', String(Date.now())); window.location.reload(); return; }
      } catch { /* storage blocked: fall through to the message */ }
    }
    reportError(err, 'screen');
  }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: 'ui-sans-serif, system-ui, sans-serif', background: '#f1f5f9' }}>
        <div style={{ maxWidth: 420, textAlign: 'center', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 28 }}>
          <div style={{ fontSize: 18, fontWeight: 600, color: '#1e293b', marginBottom: 8 }}>Something went wrong on this page</div>
          <div style={{ fontSize: 14, color: '#64748b', marginBottom: 18 }}>It has been reported automatically. Reloading usually fixes it.</div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 14, wordBreak: 'break-word', userSelect: 'text' }}>{String((this.state.err && (this.state.err.message || this.state.err)) || '').slice(0, 220)}</div>
          <button onClick={() => window.location.reload()} style={{ background: '#3b5bdb', color: '#fff', border: 0, borderRadius: 8, padding: '9px 18px', fontSize: 14, cursor: 'pointer' }}>Reload</button>
        </div>
      </div>
    );
  }
}
