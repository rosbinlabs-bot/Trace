import React, { useSyncExternalStore } from 'react';
import { saveState, subscribeSaves, retryAll, resetSaves, dismissRefused } from './saveQueue';

// Shown only when a change could not be saved.
export default function SaveStatusBanner() {
  const s = useSyncExternalStore(subscribeSaves, saveState, saveState);
  const box = "fixed left-1/2 -translate-x-1/2 bottom-20 md:bottom-4 z-[1000] w-[min(92vw,34rem)] rounded-xl border border-red-300 bg-red-50 shadow-lg p-4 text-sm text-red-900";
  if (!s.failed) return !s.refused ? null : (
    <div role="alert" className={box}>
      <div className="font-semibold">A change was not saved</div>
      <div className="mt-1 text-red-800">You do not have permission to make that change. Reload to see what is saved.</div>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => window.location.reload()} className="rounded-lg bg-red-600 text-white px-3 py-1.5 font-medium">Reload</button>
        <button type="button" onClick={dismissRefused} className="rounded-lg border border-red-300 px-3 py-1.5">Close</button>
      </div>
    </div>
  );
  const discard = () => {
    if (!window.confirm('Throw away the changes that were not saved and reload?')) return;
    resetSaves();
    window.location.reload();
  };
  return (
    <div role="alert" className={box}>
      <div className="font-semibold">Your changes are not saved</div>
      <div className="mt-1 text-red-800">{s.reason}</div>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => retryAll()} className="rounded-lg bg-red-600 text-white px-3 py-1.5 font-medium">Try again</button>
        <button type="button" onClick={discard} className="rounded-lg border border-red-300 px-3 py-1.5">Discard and reload</button>
      </div>
    </div>
  );
}
