'use client';

import Image from 'next/image';
import { useSidebar } from '@/components/ui/sidebar';

export function OrgSwitcher({ name, subtitle }: { name: string; subtitle: string }) {
  const { state, isMobile } = useSidebar();
  const showLabel = isMobile || state !== 'collapsed';
  return (
    <div className='flex items-center gap-2 px-2 py-2'>
      <div className='flex h-9 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white px-1'>
        <Image
          src='/branding/aulia-flow-logo.png'
          alt='Logo Aulia Flow'
          width={44}
          height={24}
          className='h-auto max-h-7 w-full object-contain'
          priority
        />
      </div>
      <div className={showLabel ? 'grid min-w-0 text-sm leading-tight' : 'hidden'}>
        <span className='truncate font-semibold'>{name}</span>
        <span className='text-muted-foreground truncate text-xs'>{subtitle}</span>
      </div>
    </div>
  );
}
