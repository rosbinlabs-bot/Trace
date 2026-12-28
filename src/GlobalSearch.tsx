import React from 'react';
import { useNavigate } from 'react-router-dom';
import * as S from './shared';

// Cmd+K / Ctrl+K search across projects, milestones, sub tasks, documents and people.
export default function GlobalSearch({ role }: { role: string }) {
  const navigate = useNavigate();
  const { tree } = React.useContext(S.PhaseDataContext);
  const { projects: openProjects } = React.useContext(S.ProjectsDataContext);
  const { admin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext);
  const { team } = React.useContext(S.TeamDataContext);
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState('');
  const [sel, setSel] = React.useState(0);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(o => !o); setQ(''); setSel(0); }
      else if (e.key === 'Escape') setOpen(false);
    };
    const onOpen = () => { setOpen(true); setQ(''); setSel(0); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('trace:search', onOpen);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('trace:search', onOpen); };
  }, []);

  // Built only while open, so it costs nothing the rest of the time.
  const index = React.useMemo(() => {
    if (!open) return [] as any[];
    const out: any[] = [];
    // No PMS tag, no PMS records in search.
    const projects = S.inDept(email, admin, 'pms') ? openProjects : [];
    projects.forEach((p: any) => {
      out.push({ t: 'Project', title: p.name, sub: p.industry || '', go: () => navigate('/projects', { state: { projectId: p.id } }) });
      (tree[p.id] || []).forEach((ph: any) => (ph.milestones || []).forEach((ms: any) => {
        const to = (stId?: string) => () => navigate('/phases', { state: { projectId: p.id, phaseId: ph.id, msId: ms.id, stId } });
        out.push({ t: 'Milestone', title: ms.name, sub: `${p.name} · ${ph.name}`, go: to() });
        (ms.docs || []).forEach((d: any) => out.push({ t: 'Document', title: d.n, sub: `${p.name} · ${ms.name}`, go: () => navigate('/documents') }));
        (ms.subtasks || []).forEach((st: any) => {
          out.push({ t: 'Sub Task', title: st.name, sub: `${p.name} · ${ms.name}`, go: to(st.id) });
          (st.docs || []).forEach((d: any) => out.push({ t: 'Document', title: d.n, sub: `${p.name} · ${st.name}`, go: () => navigate('/documents') }));
        });
      }));
    });
    (team || []).forEach((m: any) => out.push({ t: 'Person', title: m.name, sub: m.designation || '', go: () => navigate('/team') }));
    return out;
  }, [open, openProjects, admin, email, tree, team]);

  const results = React.useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [] as any[];
    const words = s.split(/\s+/);
    return index.filter(r => { const hay = `${r.title} ${r.sub}`.toLowerCase(); return words.every(w => hay.includes(w)); }).slice(0, 30);
  }, [q, index]);

  if (!open || role === 'client') return null;
  const pick = (r: any) => { setOpen(false); r?.go(); };
  const TONE: any = { Project: 'bg-slate-100 text-slate-700', Milestone: 'bg-violet-100 text-violet-700', 'Sub Task': 'bg-blue-100 text-blue-700', Document: 'bg-amber-100 text-amber-700', Person: 'bg-emerald-100 text-emerald-700' };
  return (
    <div className="fixed inset-0 z-[100] bg-slate-900/40 flex items-start justify-center pt-[12vh] px-4" onClick={() => setOpen(false)}>
      <div className="w-full max-w-xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden" onClick={e => e.stopPropagation()}>
        <input autoFocus value={q} placeholder="Search projects, tasks, documents, people…"
          onChange={e => { setQ(e.target.value); setSel(0); }}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(s + 1, results.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(s - 1, 0)); }
            else if (e.key === 'Enter') pick(results[sel]);
          }}
          className="w-full px-4 py-3.5 text-sm outline-none border-b border-slate-100" />
        <div className="max-h-[50vh] overflow-y-auto">
          {!q.trim() && <div className="px-4 py-6 text-sm text-slate-400 text-center">Type to search. Use ↑ ↓ and Enter. Esc closes.</div>}
          {q.trim() && !results.length && <div className="px-4 py-6 text-sm text-slate-400 text-center">Nothing found for “{q}”.</div>}
          {results.map((r, i) => (
            <button key={i} onMouseEnter={() => setSel(i)} onClick={() => pick(r)}
              className={`w-full text-left flex items-center gap-3 px-4 py-2 ${i === sel ? 'bg-slate-100' : ''}`}>
              <span className={`text-[10px] px-1.5 py-0.5 rounded w-[68px] text-center ${TONE[r.t]}`}>{r.t}</span>
              <span className="flex-1 min-w-0"><span className="block text-sm text-slate-800 truncate">{r.title}</span><span className="block text-xs text-slate-400 truncate">{r.sub}</span></span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
