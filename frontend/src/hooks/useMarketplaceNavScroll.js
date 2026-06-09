import { useEffect } from 'react';

/**
 * On marketplace routes: hide the main app navbar when scrolling down,
 * reveal it when scrolling up. Marketplace subnav stays sticky at the top.
 */
export function useMarketplaceNavScroll(isMarketplace) {
  useEffect(() => {
    const root = document.documentElement;
    if (!isMarketplace) {
      root.classList.remove('nav-main-hidden');
      return undefined;
    }

    let lastY = window.scrollY;
    let ticking = false;

    const update = () => {
      ticking = false;
      const y = window.scrollY;
      if (y <= 56) {
        root.classList.remove('nav-main-hidden');
      } else if (y - lastY > 10) {
        root.classList.add('nav-main-hidden');
      } else if (lastY - y > 10) {
        root.classList.remove('nav-main-hidden');
      }
      lastY = y;
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      root.classList.remove('nav-main-hidden');
    };
  }, [isMarketplace]);
}
