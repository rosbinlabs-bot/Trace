// Monthly Plan status window. A finalized (frozen) plan reopens for STATUS updates only, from the 1st to the
// 3rd of the following month, so the team can record what actually happened while next month's plan is prepared.
// Pure functions so the rule is easy to test: they only look at the month key ("2026-12") and today's date.
export const STATUS_WINDOW_LAST_DAY = 3;

const pad = (n: number) => String(n).padStart(2, '0');
export const nextMonthKey = (mk: string): string => { const [y, m] = mk.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`; };
export const prevMonthKey = (mk: string): string => { const [y, m] = mk.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`; };

// For the plan of month `mk`: is the window open on `today` (YYYY-MM-DD), when does it open, and when does it close.
export const statusWindow = (mk: string, today: string) => {
  const next = nextMonthKey(mk);
  const opensOn = `${next}-01`, closesOn = `${next}-${pad(STATUS_WINDOW_LAST_DAY)}`;
  return { open: today >= opensOn && today <= closesOn, opensOn, closesOn };
};

// The window has closed on last month's plan and nobody updated its status, although activities are still Pending.
export const statusMissed = (mk: string, today: string, updatedAt: string | undefined, activities: { status?: string }[]): boolean => {
  const w = statusWindow(mk, today);
  return today > w.closesOn && mk === prevMonthKey(today.slice(0, 7)) && !updatedAt && activities.some(a => a.status === 'Pending');
};
