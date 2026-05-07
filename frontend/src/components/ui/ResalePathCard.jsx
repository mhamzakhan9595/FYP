import React from 'react';
import { ArrowRight } from 'lucide-react';

/**
 * Reusable destination card for resale path selection.
 * Pure presentational component; no business logic.
 */
const ResalePathCard = ({
  variant = 'official',
  title,
  subtitle,
  description,
  ctaLabel,
  onClick,
}) => {
  return (
    <button
      type="button"
      className={`resale-destination-card ${variant}`}
      onClick={onClick}
    >
      <div className="resale-destination-overlay" />
      <div className="resale-destination-content">
        <h4>{title}</h4>
        <p>{subtitle}</p>
        <small>{description}</small>
        <div className="resale-destination-cta">
          <span>{ctaLabel}</span>
          <ArrowRight size={14} strokeWidth={1.8} aria-hidden="true" />
        </div>
      </div>
    </button>
  );
};

export default ResalePathCard;
