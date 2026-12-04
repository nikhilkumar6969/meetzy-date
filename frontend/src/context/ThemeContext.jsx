import { createContext, useContext, useEffect, useState } from 'react';

const ThemeContext = createContext(null);

function getSystemScheme() {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getStoredOverride() {
  try {
    const val = localStorage.getItem('color-scheme');
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

function syncMeta(value) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.content = value ?? 'light dark';
}

export function ThemeProvider({ children }) {
  const [override, setOverride] = useState(() => getStoredOverride());
  const [systemScheme, setSystemScheme] = useState(() => getSystemScheme());

  const resolvedScheme = override ?? systemScheme;

  useEffect(() => {
    syncMeta(override);
  }, [override]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setSystemScheme(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', onChange);

    const onStorage = (e) => {
      if (e.key === 'color-scheme') {
        const next = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : null;
        setOverride(next);
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      mq.removeEventListener('change', onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Two-state header toggle per modern-web-guidance dark-mode-toggle:
  // If target matches current system preference, remove stored value to revert to system.
  const toggleTheme = () => {
    const target = resolvedScheme === 'dark' ? 'light' : 'dark';
    try {
      if (target === systemScheme) {
        localStorage.removeItem('color-scheme');
        setOverride(null);
      } else {
        localStorage.setItem('color-scheme', target);
        setOverride(target);
      }
    } catch {
      setOverride(target === systemScheme ? null : target);
    }
  };

  // Three-state setter for Settings/Account surfaces
  const setSchemePreference = (mode) => {
    try {
      if (mode === 'system') {
        localStorage.removeItem('color-scheme');
        setOverride(null);
      } else if (mode === 'light' || mode === 'dark') {
        localStorage.setItem('color-scheme', mode);
        setOverride(mode);
      }
    } catch {
      setOverride(mode === 'system' ? null : mode);
    }
  };

  return (
    <ThemeContext.Provider
      value={{
        override,
        systemScheme,
        resolvedScheme,
        preference: override ?? 'system',
        toggleTheme,
        setSchemePreference,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
