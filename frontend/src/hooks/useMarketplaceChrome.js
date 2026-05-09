import { useOutletContext } from 'react-router-dom';

/** @returns {{ mergeChrome: (patch: Record<string, unknown>) => void }} */
export function useMarketplaceChrome() {
  const ctx = useOutletContext();
  return { mergeChrome: ctx?.mergeChrome ?? (() => {}) };
}
