import UserNotification from '../models/UserNotification.js';

/**
 * MVP notification store + optional console stub for future email/webhook.
 */
export async function notifyWallet(wallet, { type, title, body = '', metadata = {} }) {
  if (!wallet || typeof wallet !== 'string') return null;
  const w = wallet.toLowerCase();
  const doc = await UserNotification.create({
    wallet: w,
    type,
    title,
    body,
    metadata,
  });
  if (process.env.NOTIFY_LOG === '1' || process.env.NODE_ENV !== 'production') {
    console.log(`[notify] ${type} → ${w.slice(0, 10)}… ${title}`);
  }
  return doc;
}

export async function notifyMany(wallets, payload) {
  const unique = [...new Set(wallets.map((x) => String(x).toLowerCase()).filter(Boolean))];
  const docs = await UserNotification.insertMany(
    unique.map((wallet) => ({
      wallet,
      type: payload.type,
      title: payload.title,
      body: payload.body || '',
      metadata: payload.metadata || {},
    }))
  );
  return docs.length;
}
