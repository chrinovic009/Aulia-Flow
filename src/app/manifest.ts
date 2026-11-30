import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'AULIA Flow — Intelligence organisationnelle',
    short_name: 'Aulia Flow',
    description: 'Le système d’exploitation de toute entreprise : registres sur mesure, facturation, achats, stocks, finances et intelligence, même hors ligne.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#f8fafc',
    theme_color: '#0B2A5B',
    categories: ['business', 'productivity'],
    icons: [
      {
        src: '/icons/aulia-flow-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any'
      },
      {
        src: '/icons/aulia-flow-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any'
      },
      {
        src: '/icons/aulia-flow-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable'
      }
    ]
  };
}
