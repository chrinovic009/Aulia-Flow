import { AuliaFlowLogo } from '@/components/brand/aulia-flow-logo';

/** Panneau de marque des écrans d'accès : bandeau sur mobile, demi-écran sur grand écran. */
export function AuthBrandPanel() {
  return (
    <aside className='af-royal-panel relative flex flex-col justify-between overflow-hidden px-6 py-6 text-white sm:px-10 lg:min-h-dvh lg:px-14 lg:py-12'>
      <div className='flex items-center justify-between'>
        <span className='text-xs font-semibold tracking-[0.35em] text-white/80'>AULIA</span>
        <span className='hidden text-xs tracking-wide text-white/60 sm:block'>Intelligence organisationnelle</span>
      </div>

      <div className='af-rise flex items-center gap-4 py-6 lg:flex-col lg:items-start lg:gap-8 lg:py-0'>
        <AuliaFlowLogo animated className='size-16 shrink-0 drop-shadow-[0_8px_30px_rgba(240,185,58,0.25)] sm:size-20 lg:size-36' />
        <div className='space-y-2 lg:space-y-4'>
          <h2 className='font-serif text-3xl font-semibold tracking-tight sm:text-4xl lg:text-6xl'>
            AULIA <span className='af-shimmer-gold'>Flow</span>
          </h2>
          <p className='max-w-md text-sm text-white/75 sm:text-base lg:text-lg'>
            L’intelligence qui fait circuler l’entreprise : opérations, stocks, ventes et finances, avec des alertes qui préviennent avant qu’il ne soit trop tard.
          </p>
        </div>
      </div>

      <div className='hidden space-y-6 lg:block'>
        <ul className='grid grid-cols-3 gap-3 text-sm'>
          {['Percevoir', 'Anticiper', 'Agir'].map((word) => (
            <li key={word} className='rounded-xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm'>
              <span className='block h-px w-6 bg-[#f0b93a]' />
              <span className='mt-2 block font-serif text-lg'>{word}</span>
            </li>
          ))}
        </ul>
        <p className='text-xs tracking-wide text-white/55'>Une vision. Plusieurs expertises. Une ambition de continuité.</p>
      </div>
    </aside>
  );
}
