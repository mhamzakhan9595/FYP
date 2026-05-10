import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import '../styles/toast.css';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  const hideToast = useCallback(() => {
    setToast(null);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const showToast = useCallback(
    (message, options = {}) => {
      const { variant = 'info', duration = 4200, detail } = options;
      if (timerRef.current) clearTimeout(timerRef.current);
      setToast({ message, variant, detail, id: Date.now() });
      timerRef.current = setTimeout(hideToast, duration);
    },
    [hideToast]
  );

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    []
  );

  return (
    <ToastContext.Provider value={{ showToast, hideToast }}>
      {children}
      {toast && (
        <div className={`bp-toast bp-toast--${toast.variant}`} role="status" aria-live="polite">
          <div className="bp-toast__body">
            <p className="bp-toast__msg">{toast.message}</p>
            {toast.detail ? <p className="bp-toast__detail">{toast.detail}</p> : null}
          </div>
          <button type="button" className="bp-toast__close" onClick={hideToast} aria-label="Dismiss notification">
            <X size={16} strokeWidth={2} aria-hidden />
          </button>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
