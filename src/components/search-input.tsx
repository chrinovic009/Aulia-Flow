'use client';
import { useKBar } from 'kbar';
import { Icons } from '@/components/icons';
import { Button } from './ui/button';

export default function SearchInput() {
  const { query } = useKBar();
  return (
    <div className='shrink-0'>
      <Button
        variant='outline'
        className='bg-background text-muted-foreground relative h-8 w-8 justify-center rounded-[0.5rem] px-0 text-sm font-normal shadow-none sm:w-40 sm:justify-start sm:px-3 sm:pr-12 lg:w-64'
        onClick={query.toggle}
        aria-label='Rechercher'
      >
        <Icons.search className='h-4 w-4 sm:mr-2' />
        <span className='hidden sm:inline'>Rechercher…</span>
        <kbd className='bg-muted pointer-events-none absolute top-[0.3rem] right-[0.3rem] hidden h-6 items-center gap-1 rounded border px-1.5 font-mono text-[10px] font-medium opacity-100 select-none lg:flex'>
          <span className='text-xs'>Ctrl</span>K
        </kbd>
      </Button>
    </div>
  );
}
