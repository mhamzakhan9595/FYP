export const canGoBackInApp = () => {
  if (typeof window === 'undefined') return false;
  const idx = window.history?.state?.idx;
  return typeof idx === 'number' && idx > 0;
};

export const navigateToPrevious = (navigate, fallbackPath) => {
  if (canGoBackInApp()) {
    navigate(-1);
    return;
  }

  navigate(fallbackPath, { replace: true });
};
