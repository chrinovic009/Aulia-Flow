import Providers from '@/components/layout/providers';
import { Toaster } from '@/components/ui/sonner';
import { fontVariables } from '@/components/themes/font.config';
import { DEFAULT_THEME, THEMES } from '@/components/themes/theme.config';
import ThemeProvider from '@/components/themes/theme-provider';
import { ThemeColorSync } from '@/components/themes/theme-color-sync';
import { cn } from '@/lib/utils';
import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import NextTopLoader from 'nextjs-toploader';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import '../styles/globals.css';

const META_THEME_COLORS = {
  light: '#ffffff',
  dark: '#09090b'
};

const appUrl =
  process.env.NEXT_PUBLIC_APP_URL ??
  (process.env.NODE_ENV === 'development' ? 'http://localhost:3000' : undefined);

export const metadata: Metadata = {
  ...(appUrl ? { metadataBase: new URL(appUrl) } : {}),
  title: {
    default: 'Aulia Flow · Pilotage de production',
    template: '%s | Aulia Flow'
  },
  description:
    'Suivi de la production, des stocks, des ventes et des finances de l’usine Aulia Flow.',
  openGraph: {
    title: 'Aulia Flow · Pilotage de production',
    description:
      'Suivi de la production, des stocks, des ventes et des finances de l’usine Aulia Flow.',
    siteName: 'Aulia Flow',
    type: 'website',
    images: [
      {
        url: '/shadcn-dashboard.png',
        width: 3200,
        height: 1600,
        alt: 'Cockpit de pilotage Aulia Flow'
      }
    ]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Aulia Flow · Pilotage de production',
    description:
      'Suivi de la production, des stocks, des ventes et des finances de l’usine Aulia Flow.',
    images: ['/shadcn-dashboard.png']
  }
};

export const viewport: Viewport = {
  themeColor: META_THEME_COLORS.light
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const activeThemeValue = cookieStore.get('active_theme')?.value;
  const isValidTheme = THEMES.some((t) => t.value === activeThemeValue);
  const themeToApply = isValidTheme ? activeThemeValue! : DEFAULT_THEME;

  return (
    <html lang='fr' suppressHydrationWarning data-theme={themeToApply} className={fontVariables}>
      <body
        className={cn(
          'bg-background overflow-x-hidden overscroll-none font-sans antialiased'
        )}
      >
          <NextTopLoader color='var(--primary)' showSpinner={false} />
          <NuqsAdapter>
          <ThemeProvider>
          <ThemeColorSync />
          <Providers activeThemeValue={themeToApply}>
          <Toaster />
          {children}
          </Providers>
          </ThemeProvider>
          </NuqsAdapter>
      </body>
    </html>
  );
}
