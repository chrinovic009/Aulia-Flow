import type { InfobarContent } from '@/components/ui/infobar';

export const productInfoContent: InfobarContent = {
  title: 'Gestion des produits',
  sections: [
    { title: 'Catalogue', description: 'Consultez le catalogue des produits et leurs formats.', links: [] },
    { title: 'Stocks', description: 'Les niveaux de stocks et seuils sont gérés dans les modules Logistique et Dépôt.', links: [] }
  ]
};
