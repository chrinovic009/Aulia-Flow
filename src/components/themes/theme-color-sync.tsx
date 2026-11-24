'use client';

import { useTheme } from '@/components/themes/theme-provider';
import { useEffect } from 'react';

const THEME_COLORS = {
  light: '#fbf9f4',
  dark: '#0b1222'
};

export function ThemeColorSync() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const color = resolvedTheme === 'dark' ? THEME_COLORS.dark : THEME_COLORS.light;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  }, [resolvedTheme]);

  return null;
}
