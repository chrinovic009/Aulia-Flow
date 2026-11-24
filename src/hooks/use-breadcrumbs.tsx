'use client';

import { usePathname } from 'next/navigation';
import { useMemo } from 'react';

type BreadcrumbItem = {
  title: string;
  link: string;
};

/** Libellés lisibles des segments d'URL de l'espace de travail. */
const segmentLabels: Record<string, string> = {
  dashboard: 'Accueil',
  overview: 'Vue d’ensemble',
  intelligence: 'Intelligence',
  production: 'Production',
  logistics: 'Logistique',
  finance: 'Finance',
  commercial: 'Commercial',
  admin: 'Administration',
  users: 'Utilisateurs',
  organization: 'Entreprise',
  platform: 'Plateforme AULIA',
  manager: 'Manager',
  'finance-team': 'Finance',
  'logistics-team': 'Logistique',
  'marketing-team': 'Commercial',
  'depot-team': 'Dépôt',
  atelier: 'Opérations',
  notifications: 'Notifications',
  profile: 'Profil'
};

function labelFor(segment: string) {
  return segmentLabels[segment] ?? segment.charAt(0).toUpperCase() + segment.slice(1).replace(/-/g, ' ');
}

export function useBreadcrumbs() {
  const pathname = usePathname();

  return useMemo(() => {
    const segments = pathname.split('/').filter(Boolean);
    return segments.map((segment, index) => ({
      title: labelFor(segment),
      link: `/${segments.slice(0, index + 1).join('/')}`
    }));
  }, [pathname]);
}
