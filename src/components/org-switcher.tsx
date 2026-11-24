'use client';

import { AuliaFlowLogo } from '@/components/brand/aulia-flow-logo';
import { useSidebar } from '@/components/ui/sidebar';

export function OrgSwitcher({ name, subtitle }: { name: string; subtitle: string }) {
  const { state, isMobile } = useSidebar();
  const showLabel = isMobile || state !== 'collapsed';
  return (
    <div className='flex items-center gap-3 px-1 py-2 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0'>
      {/* Médaillon : le logo garde ses couleurs sur fond ivoire, cerclé d'or. */}
      <span className='flex size-10 shrink-0 items-center justify-center rounded-full bg-[#fbf9f4] shadow-md ring-1 ring-[color-mix(in_oklch,var(--gold)_70%,transparent)] group-data-[collapsible=icon]:size-8'>
        <AuliaFlowLogo className='size-8 group-data-[collapsible=icon]:size-6' surface='#fbf9f4' />
      </span>
      <div className={showLabel ? 'grid min-w-0 leading-tight' : 'hidden'}>
        <span className='truncate font-serif text-base font-semibold'>{name}</span>
        <span className='truncate text-[0.7rem] tracking-wide text-sidebar-foreground/70'>{subtitle}</span>
      </div>
    </div>
  );
}
