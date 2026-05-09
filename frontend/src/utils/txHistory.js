const KEY = 'blockpass_recent_tx_v1';
const MAX = 40;

export function pushTxRecord(entry) {
  try {
    const prev = JSON.parse(localStorage.getItem(KEY) || '[]');
    const row = {
      at: new Date().toISOString(),
      ...entry,
    };
    const next = [row, ...prev.filter((r) => r.hash !== entry.hash)].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

export function listTxHistory() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
}
