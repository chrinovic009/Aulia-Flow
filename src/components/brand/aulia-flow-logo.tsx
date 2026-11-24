'use client';

import { useId } from 'react';
import { cn } from '@/lib/utils';

/**
 * Logo AULIA Flow : le F en flèches (la circulation), le sourire (le service)
 * et la courbe dorée (la croissance), dans le cercle AULIA.
 * Les couleurs suivent le thème (clair / sombre) via les variables --af-* de globals.css.
 * `animated` rejoue le tracé du logo en boucle (indicateur de chargement) ;
 * l'animation est désactivée si l'utilisateur a demandé moins de mouvement.
 */
export function AuliaFlowLogo({
  animated = false,
  className,
  title = 'AULIA Flow',
  surface
}: {
  animated?: boolean;
  className?: string;
  title?: string;
  /** Couleur de la surface sous le logo (par défaut le fond de page), pour le liseré du sourire. */
  surface?: string;
}) {
  const id = useId().replace(/:/g, '');
  const main = `af-main-${id}`;
  const smile = `af-smile-${id}`;
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox='10 10 380 380'
      role={title ? 'img' : undefined}
      aria-label={title || undefined}
      className={cn('af-logo', animated && 'af-logo--animated', className)}
      style={surface ? ({ '--af-gap': surface } as React.CSSProperties) : undefined}
      data-surface={surface ? 'fixed' : undefined}
      aria-hidden={title ? undefined : true}
    >
      <defs>
        <linearGradient id={main} gradientUnits='userSpaceOnUse' x1='60' y1='60' x2='340' y2='340'>
          <stop offset='0' style={{ stopColor: 'var(--af-deep)' }} />
          <stop offset='1' style={{ stopColor: 'var(--af-mid)' }} />
        </linearGradient>
        <linearGradient id={smile} gradientUnits='userSpaceOnUse' x1='110' y1='0' x2='300' y2='0'>
          <stop offset='0' style={{ stopColor: 'var(--af-mid)' }} />
          <stop offset='1' style={{ stopColor: 'var(--af-sky)' }} />
        </linearGradient>
      </defs>
      <g className='af-all'>
        <path className='af-ring' strokeDasharray='951.5 1011.5' d='M141.9 359.7 A170 170 0 1 1 258.1 359.7' fill='none' stroke={`url(#${main})`} strokeWidth='10' strokeLinecap='round' />
        <path className='af-stem' strokeDasharray='241.5 301.5' d='M168 292 V152 Q168 124 196 124 H250' fill='none' stroke={`url(#${main})`} strokeWidth='28' strokeLinecap='round' strokeLinejoin='round' />
        <path className='af-mid' strokeDasharray='56 116' d='M168 202 H222' fill='none' stroke={`url(#${main})`} strokeWidth='28' strokeLinecap='round' />
        <g className='af-heads'>
          <polygon points='244,100 290,124 244,148' fill={`url(#${main})`} stroke={`url(#${main})`} strokeWidth='4' strokeLinejoin='round' />
          <polygon points='216,180 256,202 216,224' fill={`url(#${main})`} stroke={`url(#${main})`} strokeWidth='4' strokeLinejoin='round' />
        </g>
        <path className='af-sw' strokeDasharray='217.3 277.3' d='M112 262 C150 318 236 318 296 246' fill='none' style={{ stroke: 'var(--af-gap)' }} strokeWidth='28' strokeLinecap='round' />
        <path className='af-sw' strokeDasharray='217.3 277.3' d='M112 262 C150 318 236 318 296 246' fill='none' stroke={`url(#${smile})`} strokeWidth='14' strokeLinecap='round' />
        <polyline className='af-gold' strokeDasharray='174.7 234.7' points='141.9,359.7 162,359.7 178,342 192,352 212,322 228,334 251,302 235,303' fill='none' style={{ stroke: 'var(--af-gold)' }} strokeWidth='8' strokeLinecap='round' strokeLinejoin='round' />
      </g>
    </svg>
  );
}

/** Indicateur de chargement plein écran ou en bloc, avec le logo animé. */
export function AuliaFlowLoader({ label = 'Chargement…', className }: { label?: string; className?: string }) {
  return (
    <div role='status' aria-live='polite' className={cn('flex flex-col items-center justify-center gap-3 py-16', className)}>
      <AuliaFlowLogo animated className='size-20' title='' />
      <span className='text-muted-foreground text-sm'>{label}</span>
    </div>
  );
}
