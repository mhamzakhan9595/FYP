import React, { useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ShoppingBag, BarChart3, CalendarDays, Ticket } from 'lucide-react';
import { getMarketplaceFooterTipsModel } from '../../utils/marketplaceFooterTipsModel.js';
import '../../Common.css';

/**
 * Shared footer: contextual tips + the same quick actions as Sell Tickets,
 * rendered once under the marketplace layout for hub cohesion.
 */
export default function MarketplaceFooterTipsActions() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const model = useMemo(() => getMarketplaceFooterTipsModel(pathname), [pathname]);

  if (!model) return null;

  return (
    <footer className="mp-layout-footer-tips" aria-labelledby={`mp-footer-tips-${model.segment}`}>
      <div className="selling-tips card">
        <h4 id={`mp-footer-tips-${model.segment}`}>{model.tipsTitle}</h4>
        <div className="tips-grid">
          {model.tips.map(({ Icon, title, body }, idx) => (
            <div key={`${model.segment}-${idx}`} className="tip-item">
              <div className="tip-icon">
                <Icon size={16} strokeWidth={1.8} aria-hidden />
              </div>
              <div className="tip-content">
                <strong>{title}</strong>
                <p>{body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="quick-actions card">
        <h4>{model.quickTitle}</h4>
        <div className="actions-grid">
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/marketplace/browse')}>
            <span className="action-icon">
              <ShoppingBag size={16} strokeWidth={1.8} aria-hidden />
            </span>
            Browse Tickets
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/dashboard')}>
            <span className="action-icon">
              <BarChart3 size={16} strokeWidth={1.8} aria-hidden />
            </span>
            Dashboard
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/marketplace/events')}>
            <span className="action-icon">
              <CalendarDays size={16} strokeWidth={1.8} aria-hidden />
            </span>
            Buy More Tickets
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/tickets')}>
            <span className="action-icon">
              <Ticket size={16} strokeWidth={1.8} aria-hidden />
            </span>
            View All Tickets
          </button>
        </div>
      </div>
    </footer>
  );
}
