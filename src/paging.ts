// The server returns at most 1,000 rows per request and drops the rest without an error,
// so every list that can grow past that is read page by page.
export const PAGE = 1000;

// `query` must return a new query each time, with an order that is unique per row --
// otherwise rows can repeat or go missing between pages. `max` stops after that many rows.
export async function selectAll(query: () => any, max = Infinity): Promise<{ data: any[] | null; error: any }> {
  const rows: any[] = [];
  while (rows.length < max) {
    const size = Math.min(PAGE, max - rows.length);
    const { data, error } = await query().range(rows.length, rows.length + size - 1);
    if (error) return { data: null, error };
    rows.push(...(data || []));
    if ((data || []).length < size) break;
  }
  return { data: rows, error: null };
}
