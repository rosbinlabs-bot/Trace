// Client remarks on a milestone / sub task.
//
// A remark the client posts in the Client Portal is stored on the item (item.remarks, kind 'client' or
// 'change-request') AND announced as a project notification. The notification is saved on its own, so it can
// reach the team even when the item's own copy has not synced. To be sure a remark the team was told about is
// always readable inside the task, remarks are merged with the matching notifications (de-duplicated by text).
// "Dismiss" only hides a remark from the Client Remarks panel on Phase Management (item.crDismissed holds the
// dismissed remark ids) -- it stays in the task's own Remarks log as history.
export const isClientKind = (k?: string) => k === 'client' || k === 'change-request';

const textOf = (msg: string) => { const m = /:\s*"([\s\S]*)"\s*$/.exec(msg || ''); return m ? m[1].trim() : ''; };
const norm = (t: string) => (t || '').replace(/\s+/g, ' ').trim().toLowerCase();

export function mergeRemarks(item: any, notifications: any[], projectId: string, phId: string, msId: string, stId?: string) {
  const own: any[] = item?.remarks || [];
  const seen = new Set(own.filter((r) => isClientKind(r.kind)).map((r) => norm(r.text)));
  const extra: any[] = [];
  (notifications || []).forEach((n) => {
    if ((n.type !== 'Client Remark' && n.type !== 'Client Requested Changes') || n.projectId !== projectId) return;
    if (n.phaseId !== phId || n.msId !== msId || (stId ? n.stId !== stId : !!n.stId)) return;
    const text = textOf(n.message);
    if (!text || seen.has(norm(text))) return;
    seen.add(norm(text));
    extra.push({ id: n.id, text, by: 'Client', at: n.createdAt || n.when || '', kind: n.type === 'Client Remark' ? 'client' : 'change-request', fromNotification: true });
  });
  if (!extra.length) return own;
  return [...own, ...extra].sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

export type ClientRemarkRow = { key: string; id: string; text: string; by: string; at: string; kind: string; level: 'Milestone' | 'Sub Task'; itemName: string; phase: any; ms: any; st?: any };

// Every client remark on the project that has not been dismissed, newest first.
export function openClientRemarks(phases: any[], notifications: any[], projectId: string): ClientRemarkRow[] {
  const out: ClientRemarkRow[] = [];
  const add = (item: any, ph: any, ms: any, st?: any) => {
    const gone = new Set(item.crDismissed || []);
    mergeRemarks(item, notifications, projectId, ph.id, ms.id, st?.id).forEach((r: any) => {
      if (!isClientKind(r.kind) || gone.has(r.id)) return;
      out.push({ key: `${item.id}:${r.id}`, id: r.id, text: r.text, by: r.by || 'Client', at: r.at, kind: r.kind, level: st ? 'Sub Task' : 'Milestone', itemName: item.name, phase: ph, ms, st });
    });
  };
  (phases || []).forEach((ph) => (ph.milestones || []).forEach((ms: any) => { add(ms, ph, ms); (ms.subtasks || []).forEach((st: any) => add(st, ph, ms, st)); }));
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
