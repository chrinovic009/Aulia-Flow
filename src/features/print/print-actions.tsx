'use client';

import { useEffect } from 'react';

/** Boutons d'impression ; `?auto=1` lance l'impression à l'ouverture (ticket de caisse). */
export function PrintActions() {
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('auto') === '1') window.setTimeout(() => window.print(), 300);
  }, []);
  return (
    <div className='print-hide mx-auto mb-4 flex max-w-[210mm] justify-end gap-2 px-4'>
      <button type='button' onClick={() => window.history.back()} className='rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm'>
        Retour
      </button>
      <button type='button' onClick={() => window.print()} className='rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white'>
        Imprimer / PDF
      </button>
    </div>
  );
}
