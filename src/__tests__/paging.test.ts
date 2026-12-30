import { describe, it, expect } from 'vitest';
import { selectAll } from '../paging';

// Stands in for the server: never returns more than 1,000 rows for one request.
const server = (total: number, calls: [number, number][] = []) => () => ({
  range: async (from: number, to: number) => {
    calls.push([from, to]);
    const n = Math.max(0, Math.min(to + 1, total) - from);
    return { data: Array.from({ length: Math.min(n, 1000) }, (_, i) => from + i), error: null };
  },
});

describe('selectAll', () => {
  it('reads past the 1,000-row ceiling with no gaps or repeats', async () => {
    const { data } = await selectAll(server(2345));
    expect(data).toEqual(Array.from({ length: 2345 }, (_, i) => i));
  });
  it('stops after one empty page when the last page is exactly full', async () => {
    const calls: [number, number][] = [];
    const { data } = await selectAll(server(2000, calls));
    expect(data).toHaveLength(2000);
    expect(calls).toHaveLength(3);
  });
  it('honours a limit above one page', async () => {
    const calls: [number, number][] = [];
    const { data } = await selectAll(server(5000, calls), 1500);
    expect(data).toHaveLength(1500);
    expect(calls).toEqual([[0, 999], [1000, 1499]]);
  });
  it('returns the error and no partial list', async () => {
    let n = 0;
    const r = await selectAll(() => ({ range: async () => (n++ ? { data: null, error: 'boom' } : { data: Array(1000).fill(1), error: null }) }));
    expect(r).toEqual({ data: null, error: 'boom' });
  });
});
