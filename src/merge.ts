// Three-way merge used when saving shared data, so two people editing the same record at the same time do not
// overwrite each other (previously the last save won and silently threw the other person's change away).
//   base   = what this browser last loaded before the edit
//   mine   = what this browser wants to save
//   theirs = what is on the server right now (may include other people's changes)
// Rules: anything I did not touch comes from theirs; anything I changed comes from mine; arrays of objects with an `id`
// are merged item by item (so adding / removing / editing different items never collides); if we both changed the very
// same field, mine wins (I am the one saving).

// The database hands fields back in its own order, so two copies of one record must compare equal whatever the order.
const canon = (v: any): string | undefined => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
export const same = (a: any, b: any) => a === b || canon(a) === canon(b);
const isObj = (v: any) => v && typeof v === 'object' && !Array.isArray(v);
const isIdArray = (v: any) => Array.isArray(v) && v.length > 0 && v.every((x) => isObj(x) && x.id !== undefined);

export function merge3(base: any, mine: any, theirs: any): any {
  if (same(mine, base)) return theirs === undefined ? mine : theirs; // I changed nothing here
  if (same(theirs, base) || theirs === undefined) return mine;       // they changed nothing here
  if (same(mine, theirs)) return mine;

  if (isObj(mine) && isObj(theirs)) {
    const b = isObj(base) ? base : {};
    const out: any = {};
    const keys = new Set([...Object.keys(theirs), ...Object.keys(mine), ...Object.keys(b)]);
    keys.forEach((k) => {
      const inMine = k in mine, inTheirs = k in theirs, inBase = k in b;
      if (!inMine && inBase) { if (!same(theirs[k], b[k])) out[k] = theirs[k]; return; } // I removed it (unless they edited it)
      if (!inTheirs && inBase) { if (!same(mine[k], b[k])) out[k] = mine[k]; return; }  // they removed it (unless I edited it)
      out[k] = merge3(b[k], mine[k], theirs[k]);
    });
    return out;
  }

  if ((isIdArray(mine) || mine.length === 0) && (isIdArray(theirs) || theirs.length === 0) && Array.isArray(mine) && Array.isArray(theirs)) {
    const b: any[] = Array.isArray(base) ? base : [];
    const bMap = new Map(b.map((x) => [x.id, x]));
    const mMap = new Map(mine.map((x: any) => [x.id, x]));
    const tMap = new Map(theirs.map((x: any) => [x.id, x]));
    const out: any[] = [];
    const used = new Set<any>();
    // their order first (it already contains everyone else's additions), merging each item
    theirs.forEach((t: any) => {
      const id = t.id; used.add(id);
      if (mMap.has(id)) out.push(merge3(bMap.get(id), mMap.get(id), t));
      else if (bMap.has(id)) { if (!same(t, bMap.get(id))) out.push(t); } // I deleted it -- unless they edited it meanwhile
      else out.push(t);                                                    // new from them
    });
    // then my additions (and my edits to things they deleted)
    mine.forEach((m: any) => {
      if (used.has(m.id)) return;
      if (!bMap.has(m.id) || !same(m, bMap.get(m.id))) out.push(m);
    });
    return out;
  }
  return mine;
}
