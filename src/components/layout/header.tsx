import React from 'react';
import { SidebarTrigger } from '../ui/sidebar';
import { Separator } from '../ui/separator';
import { Breadcrumbs } from '../breadcrumbs';
import SearchInput from '../search-input';
import { ThemeSelector } from '../themes/theme-selector';
import { ThemeModeToggle } from '../themes/theme-mode-toggle';
import { NotificationCenter } from '@/features/notifications/components/notification-center';
import { OfflineSync } from '@/features/offline/components/offline-sync';

export default function Header({ userId }: { userId?: string }) {
  return (
    <header className='bg-background/70 supports-[backdrop-filter]:bg-background/55 sticky top-0 z-20 flex h-14 min-w-0 shrink-0 items-center justify-between gap-1 border-b border-border/60 backdrop-blur-xl sm:h-16 md:h-14'>
      <span aria-hidden className='pointer-events-none absolute inset-x-0 -bottom-px h-px bg-gradient-to-r from-transparent via-[color:var(--gold)]/50 to-transparent' />
      <div className='flex min-w-0 flex-1 items-center gap-1 px-2 sm:gap-2 sm:px-4'>
        <SidebarTrigger className='-ml-1' />
        <Separator orientation='vertical' className='mr-1 h-4 shrink-0 data-vertical:self-center sm:mr-2' />
        <div className='min-w-0 overflow-hidden'><Breadcrumbs /></div>
      </div>

      <div className='flex shrink-0 items-center gap-1 px-2 sm:gap-2 sm:px-4'>
        {userId ? <OfflineSync userId={userId} /> : null}
        <SearchInput />
        <ThemeModeToggle />
        <ThemeSelector />
        <NotificationCenter />
      </div>
    </header>
  );
}
