import React from 'react';
import { motion } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';

export default function ThemeToggle({ className = '' }) {
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === 'light';

  return (
    <motion.button
      type="button"
      className={`theme-toggle ${className}`.trim()}
      onClick={toggleTheme}
      aria-label={isLight ? 'Switch to dark theme' : 'Switch to light theme'}
      title={isLight ? 'Dark mode' : 'Light mode'}
      whileTap={{ scale: 0.94 }}
      whileHover={{ scale: 1.04 }}
    >
      <span className="theme-toggle__track" aria-hidden>
        <motion.span
          className="theme-toggle__thumb"
          layout
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        >
          {isLight ? (
            <Sun size={15} strokeWidth={2} className="theme-toggle__icon" />
          ) : (
            <Moon size={15} strokeWidth={2} className="theme-toggle__icon" />
          )}
        </motion.span>
      </span>
    </motion.button>
  );
}
