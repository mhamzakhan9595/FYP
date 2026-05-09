import { CONFIG } from '../config.js';

export function explorerTxUrl(txHash) {
  if (!txHash || !CONFIG.explorerTxUrlTemplate) return null;
  return CONFIG.explorerTxUrlTemplate.replace(/\{hash\}/g, txHash).replace('%s', txHash);
}
