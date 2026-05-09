import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { navigateToPrevious } from '../../utils/navigation.js';

/**
 * Shared marketplace page chrome: one back control, title, subtitle, optional actions.
 */
const MarketplaceChromeBar = ({ chrome }) => {
  const navigate = useNavigate();
  const { title, subtitle, showBack, backFallback, actions } = chrome;

  if (!title && !subtitle && !showBack && !actions) return null;

  const hasTitles = Boolean(title) || Boolean(subtitle);

  return (
    <div className="mp-chrome" role="region" aria-label="Marketplace page context">
      <div className={`mp-chrome__main${!hasTitles ? ' mp-chrome__main--compact' : ''}`}>
        {showBack ? (
          <button
            type="button"
            className="mp-chrome__back"
            onClick={() => navigateToPrevious(navigate, backFallback || '/marketplace')}
          >
            <ArrowLeft size={18} strokeWidth={1.8} aria-hidden />
            <span>Back</span>
          </button>
        ) : (
          <span className="mp-chrome__back-spacer" aria-hidden />
        )}
        {hasTitles ? (
          <div className="mp-chrome__titles">
            {title ? <h1 className="mp-chrome__title">{title}</h1> : null}
            {subtitle ? <p className="mp-chrome__subtitle">{subtitle}</p> : null}
          </div>
        ) : null}
      </div>
      {actions ? <div className="mp-chrome__actions">{actions}</div> : null}
    </div>
  );
};

export default MarketplaceChromeBar;
