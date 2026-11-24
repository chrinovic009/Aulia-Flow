'use client';

import { AuliaFlowLogo } from '@/components/brand/aulia-flow-logo';
import { useSidebar } from '@/components/ui/sidebar';

export function OrgSwitcher({ name, subtitle }: { name: string; subtitle: string }) {
  const { state, isMobile } = useSidebar();
  const showLabel = isMobile || state !== 'collapsed';
  return (
    <div className='flex items-center gap-2 px-2 py-2'>
      <AuliaFlowLogo className='size-9 shrink-0' surface='var(--sidebar)' />
      <div className={showLabel ? 'grid min-w-0 text-sm leading-tight' : 'hidden'}>
        <span className='truncate font-semibold'>{name}</span>
        <span className='text-muted-foreground truncate text-xs'>{subtitle}</span>
      </div>
    </div>
  );
}
