'use client';

import { useId, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

interface ToggleFormProps {
  title: string;
  children: ReactNode;
}

export function ToggleForm({ title, children }: ToggleFormProps) {
  const [open, setOpen] = useState(false);
  const contentId = useId();

  return (
    <section className='space-y-3'>
      <Button
        type='button'
        variant='outline'
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? 'Masquer' : 'Afficher'} le formulaire : {title}
      </Button>
      <div id={contentId} hidden={!open}>
        {children}
      </div>
    </section>
  );
}
