import Ticket from '../models/Ticket.js';
import blockchainService from './blockchainService.js';

/**
 * Align a single ticket row with on-chain owner, resale count, and used flag.
 */
export async function reconcileTicketFromChain(tokenId) {
  const tid = Number(tokenId);
  if (!Number.isFinite(tid)) return { ok: false, error: 'bad tokenId' };

  let owner;
  try {
    owner = await blockchainService.getOwner(tid);
  } catch (e) {
    return { ok: false, error: e.message || 'chain read failed' };
  }
  if (!owner) return { ok: false, error: 'no owner on chain' };

  const [resaleCount, usedOnChain] = await Promise.all([
    blockchainService.getResaleCount(tid),
    blockchainService.ticketUsedOnChain(tid),
  ]);

  const t = await Ticket.findOne({ tokenId: tid });
  if (!t) return { ok: false, error: 'ticket not in database' };

  t.owner = owner.toLowerCase();
  t.resaleCount = resaleCount;
  t.isUsed = usedOnChain;
  if (usedOnChain && !t.usedAt) t.usedAt = new Date();
  if (!usedOnChain) {
    t.usedAt = undefined;
  }
  t.$isBlockchainUpdate = true;
  await t.save();

  return { ok: true, tokenId: tid, owner: t.owner, resaleCount, isUsed: usedOnChain };
}

export async function reconcileTicketBatch(tokenIds, max = 100) {
  const ids = tokenIds.map(Number).filter((n) => Number.isFinite(n)).slice(0, max);
  const results = [];
  for (const id of ids) {
    try {
      results.push(await reconcileTicketFromChain(id));
    } catch (e) {
      results.push({ ok: false, tokenId: id, error: e.message });
    }
  }
  return results;
}
