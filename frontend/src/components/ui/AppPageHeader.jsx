import React from 'react';
import './AppPageHeader.css';

/**
 * Shared premium page hero for dashboard, organizer workspace, and inventory views.
 * Keeps typography, spacing, and glass treatment aligned with the marketplace shell.
 *
 * Variants: default | compact | dashboard | workspace
 * Modifiers: pass className e.g. app-page-header--welcome for a tighter SaaS greeting.
 */
const AppPageHeader = ({
  variant = 'default',
  eyebrow,
  title,
  subtitle,
  icon: Icon,
  actions,
  className = '',
}) => {
  const variants = String(variant || '')
    .split(/\s+/)
    .map((v) => v.trim())
    .filter(Boolean);
  const rootClass = ['app-page-header', ...variants.map((v) => `app-page-header--${v}`), className]
    .filter(Boolean)
    .join(' ');

  return (
    <header className={rootClass} role="banner">
      <div className="app-page-header__inner">
        <div className="app-page-header__copy">
          {eyebrow ? <p className="app-page-header__eyebrow">{eyebrow}</p> : null}
          <div className="app-page-header__title-row">
            {Icon ? (
              <span className="app-page-header__icon icon-chip icon-chip--admin" aria-hidden>
                <Icon size={20} strokeWidth={1.8} />
              </span>
            ) : null}
            {title ? <h1 className="app-page-header__title">{title}</h1> : null}
          </div>
          {subtitle ? <p className="app-page-header__subtitle">{subtitle}</p> : null}
        </div>
        {actions ? <div className="app-page-header__actions">{actions}</div> : null}
      </div>
    </header>
  );
};

/** Immersive dashboard greeting — minimal chrome, marketplace-aligned. */
export function DashboardHero({ className = '', ...props }) {
  return (
    <AppPageHeader
      variant="dashboard"
      className={['app-page-header--welcome', className].filter(Boolean).join(' ')}
      {...props}
    />
  );
}

/** Organizer / creator studio pages. */
export function WorkspaceHeader({ className = '', ...props }) {
  return (
    <AppPageHeader
      variant="workspace compact"
      className={className}
      {...props}
    />
  );
}

/** Alias for hub-style pages that mirror marketplace heroes. */
export function MarketplacePageHero({ className = '', ...props }) {
  return <AppPageHeader variant="compact" className={className} {...props} />;
}

export default AppPageHeader;
