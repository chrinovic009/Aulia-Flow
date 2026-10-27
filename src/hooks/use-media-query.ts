import { useSyncExternalStore } from 'react';

export function useMediaQuery() {
  const isOpen = useSyncExternalStore(
    (callback) => {
      const mediaQuery = window.matchMedia('(max-width: 768px)');
      mediaQuery.addEventListener('change', callback);
      return () => mediaQuery.removeEventListener('change', callback);
    },
    () => window.matchMedia('(max-width: 768px)').matches,
    () => false
  );
  return { isOpen };
}
