import React from 'react';
import { Zap } from 'lucide-react';

/**
 * Shared gas / fee disclosure before batch marketplace txs (listing or in-place price batch).
 * `preview` matches {@link previewBulkListTicketsGas} batch/legacy shapes.
 */
export default function MarketplaceBatchGasConfirmModal({
  open,
  preview,
  variant = 'listing',
  onClose,
  onConfirm,
  title,
  feeAlertBody,
}) {
  if (!open || !preview) return null;

  const heading =
    title ||
    (variant === 'priceUpdate'
      ? 'Confirm batch price update & network fee'
      : 'Confirm bulk listing & network fee');

  const defaultFeeAlert =
    variant === 'priceUpdate' ? (
      <>
        <span style={{ fontWeight: 700, display: 'block', marginBottom: 6, color: 'var(--warning-dark)' }}>
          Network fee (gas) will be deducted from your wallet
        </span>
        In-place price updates keep tickets in marketplace escrow. Gas is separate from ticket prices. Your wallet shows
        the exact upper bound before each signature.
      </>
    ) : (
      <>
        <span style={{ fontWeight: 700, display: 'block', marginBottom: 6, color: 'var(--warning-dark)' }}>
          Network fee (gas) will be deducted from your wallet
        </span>
        Listing moves each NFT into the marketplace escrow on-chain. Gas is separate from your listing price. Your wallet
        shows the exact upper bound before each signature.
      </>
    );

  const ticketsLabel = variant === 'priceUpdate' ? 'Listings to update' : 'Tickets to list';

  const blockLimitDisabled =
    preview.mode === 'batch' && preview.exceedsBlockLimit;

  return (
    <div
      className="mint-gas-modal-overlay"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="mint-gas-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="marketplace-batch-gas-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h4 id="marketplace-batch-gas-modal-title">{heading}</h4>

        <div className="mint-gas-modal__fee-alert">
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <Zap size={20} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <div>{feeAlertBody ?? defaultFeeAlert}</div>
          </div>
        </div>

        <dl className="mint-gas-modal__stats">
          <dt>{ticketsLabel}</dt>
          <dd>{preview.tickets}</dd>

          {preview.mode === 'batch' ? (
            <>
              <dt>Wallet confirmations (batches)</dt>
              <dd>{preview.batches}</dd>
              <dt>Estimated gas (first batch simulation)</dt>
              <dd>{Number(preview.estimatedGas).toLocaleString()} units</dd>
              <dt>Gas limit we’ll request (first batch)</dt>
              <dd>
                {Number(preview.gasLimitWithBuffer).toLocaleString()} units (includes safety buffer)
              </dd>
              <dt>Approximate max network fee (all batches, rough)</dt>
              <dd>
                {preview.approxTotalFeeEth != null
                  ? `${Number(preview.approxTotalFeeEth).toLocaleString(undefined, {
                      maximumFractionDigits: 8,
                      minimumFractionDigits: 0,
                    })} ETH`
                  : '— your wallet will show the exact amount before signing'}
              </dd>
            </>
          ) : (
            <>
              <dt>Wallet confirmations</dt>
              <dd>{preview.walletConfirmations} (one per ticket)</dd>
              <dt>Estimated gas (single listing simulation)</dt>
              <dd>{Number(preview.estimatedGasPerTx).toLocaleString()} units</dd>
              <dt>Gas limit per listing (buffered)</dt>
              <dd>{Number(preview.gasLimitWithBufferPerTx).toLocaleString()} units</dd>
              <dt>Approximate max network fee (all listings, rough)</dt>
              <dd>
                {preview.approxTotalFeeEth != null
                  ? `${Number(preview.approxTotalFeeEth).toLocaleString(undefined, {
                      maximumFractionDigits: 8,
                      minimumFractionDigits: 0,
                    })} ETH`
                  : '— your wallet will show each fee before signing'}
              </dd>
            </>
          )}

          <dt>Network gas ceiling (per transaction)</dt>
          <dd>{Number(preview.safeGasCeiling).toLocaleString()} units</dd>
        </dl>

        {preview.needsApprovalFirst && (
          <p style={{ fontSize: 13, color: 'var(--warning-dark)', margin: '0 0 12px', lineHeight: 1.45 }}>
            You may need to approve the marketplace for your NFTs first — that can be an extra transaction before
            transactions below run.
          </p>
        )}

        <p style={{ fontSize: 12, color: 'var(--text-tertiary)', lineHeight: 1.45, margin: '0 0 14px' }}>
          {preview.feeDetailNote}
        </p>

        {preview.mode === 'batch' && preview.exceedsBlockLimit && (
          <div className="mint-gas-modal__block-error">
            This batch is too large for one transaction on this network (gas would exceed the block limit).
            {preview.suggestedMaxTickets != null && (
              <>
                {' '}
                Try selecting about <strong>{preview.suggestedMaxTickets}</strong> tickets or fewer per batch.
              </>
            )}
          </div>
        )}

        <div className="mint-gas-modal__actions">
          <button
            type="button"
            className="web3-primary-submit"
            onClick={onClose}
            style={{
              padding: '10px 18px',
              background: 'var(--surface-secondary)',
              border: '1px solid var(--border-medium)',
              color: 'var(--text-primary)',
              borderRadius: '10px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            className="web3-primary-submit"
            onClick={onConfirm}
            disabled={blockLimitDisabled}
            style={{
              padding: '10px 18px',
              background: blockLimitDisabled ? 'var(--text-tertiary)' : 'var(--primary)',
              color: 'var(--text-on-primary)',
              border: 'none',
              borderRadius: '10px',
              fontWeight: 600,
              cursor: blockLimitDisabled ? 'not-allowed' : 'pointer',
              opacity: blockLimitDisabled ? 0.65 : 1,
            }}
          >
            Proceed in wallet
          </button>
        </div>
      </div>
    </div>
  );
}
