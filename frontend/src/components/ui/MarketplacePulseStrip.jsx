import React from 'react';
import './MarketplacePulseStrip.css';

const MarketplacePulseStrip = ({ items = [], ariaLabel = 'Marketplace live pulse' }) => {
  const cleanItems = items.filter((item) => typeof item === 'string' && item.trim().length > 0);
  if (cleanItems.length === 0) return null;

  const loopItems = [...cleanItems, ...cleanItems];

  return (
    <section className="mp-pulse-strip" aria-label={ariaLabel}>
      <div className="mp-pulse-strip__viewport">
        <ul className="mp-pulse-strip__track">
          {loopItems.map((item, index) => (
            <li key={`${item}-${index}`} className="mp-pulse-strip__item">
              <span className="mp-pulse-strip__dot" aria-hidden />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default MarketplacePulseStrip;
