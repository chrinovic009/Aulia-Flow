import type { SectorKey } from '@/lib/organization/catalog';
import type { FieldDefinition } from './fields';

/**
 * Modèles de registres prêts à l'emploi. Ils sont proposés selon le secteur et
 * restent entièrement modifiables ; une entreprise peut aussi partir de zéro.
 */
export type RegisterTemplate = {
  key: string;
  name: string;
  description: string;
  icon: string;
  sectors: SectorKey[] | 'all';
  fields: FieldDefinition[];
};

const f = (key: string, label: string, type: FieldDefinition['type'], extra: Partial<FieldDefinition> = {}): FieldDefinition => ({ key, label, type, ...extra });

export const REGISTER_TEMPLATES: RegisterTemplate[] = [
  // Santé
  { key: 'patients', name: 'Patients', description: 'Dossier administratif des patients.', icon: 'user', sectors: ['HEALTH'], fields: [
    f('nom', 'Nom complet', 'text', { required: true }), f('sexe', 'Sexe', 'select', { options: ['Féminin', 'Masculin'] }), f('naissance', 'Date de naissance', 'date'),
    f('telephone', 'Téléphone', 'phone'), f('adresse', 'Adresse', 'text'), f('groupe_sanguin', 'Groupe sanguin', 'select', { options: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Inconnu'] }),
    f('assurance', 'Assurance / employeur', 'text'), f('contact_urgence', 'Contact d’urgence', 'text')] },
  { key: 'consultations', name: 'Consultations', description: 'Passages, motifs et orientation.', icon: 'kanban', sectors: ['HEALTH'], fields: [
    f('patient', 'Patient', 'text', { required: true }), f('date', 'Date et heure', 'datetime', { required: true }), f('service', 'Service', 'select', { options: ['Médecine générale', 'Pédiatrie', 'Gynécologie', 'Chirurgie', 'Urgences', 'Laboratoire', 'Autre'] }),
    f('motif', 'Motif', 'text'), f('observations', 'Observations', 'textarea'), f('montant', 'Montant facturé', 'money')] },
  // Éducation
  { key: 'eleves', name: 'Élèves', description: 'Inscriptions et responsables.', icon: 'user', sectors: ['EDUCATION'], fields: [
    f('nom', 'Nom complet', 'text', { required: true }), f('classe', 'Classe / promotion', 'text', { required: true }), f('naissance', 'Date de naissance', 'date'),
    f('sexe', 'Sexe', 'select', { options: ['Féminin', 'Masculin'] }), f('responsable', 'Parent / tuteur', 'text'), f('telephone', 'Téléphone du responsable', 'phone'), f('boursier', 'Boursier', 'boolean')] },
  { key: 'evaluations', name: 'Évaluations', description: 'Notes par élève, matière et période.', icon: 'check', sectors: ['EDUCATION'], fields: [
    f('eleve', 'Élève', 'text', { required: true }), f('matiere', 'Matière', 'text', { required: true }), f('periode', 'Période', 'select', { options: ['1er trimestre', '2e trimestre', '3e trimestre', 'Examen'] }),
    f('note', 'Note', 'number', { required: true }), f('sur', 'Sur', 'number'), f('appreciation', 'Appréciation', 'textarea')] },
  // Hôtellerie
  { key: 'chambres', name: 'Chambres', description: 'Inventaire et état des chambres.', icon: 'workspace', sectors: ['HOSPITALITY'], fields: [
    f('numero', 'Numéro', 'text', { required: true }), f('type', 'Type', 'select', { options: ['Simple', 'Double', 'Suite', 'Appartement'] }), f('tarif', 'Tarif par nuit', 'money'),
    f('etat', 'État', 'select', { options: ['Libre', 'Occupée', 'En nettoyage', 'Hors service'] })] },
  { key: 'reservations', name: 'Réservations', description: 'Séjours et événements.', icon: 'kanban', sectors: ['HOSPITALITY'], fields: [
    f('client', 'Client', 'text', { required: true }), f('telephone', 'Téléphone', 'phone'), f('arrivee', 'Arrivée', 'date', { required: true }), f('depart', 'Départ', 'date'),
    f('chambre', 'Chambre / salle', 'text'), f('personnes', 'Nombre de personnes', 'number'), f('acompte', 'Acompte reçu', 'money'), f('statut', 'Statut', 'select', { options: ['Confirmée', 'En attente', 'Annulée', 'Terminée'] })] },
  // Immobilier
  { key: 'biens', name: 'Biens', description: 'Parc immobilier géré.', icon: 'workspace', sectors: ['REAL_ESTATE'], fields: [
    f('reference', 'Référence', 'text', { required: true }), f('adresse', 'Adresse', 'text', { required: true }), f('type', 'Type', 'select', { options: ['Appartement', 'Maison', 'Bureau', 'Entrepôt', 'Terrain', 'Commerce'] }),
    f('surface', 'Surface', 'number', { unit: 'm²' }), f('loyer', 'Loyer mensuel', 'money'), f('statut', 'Statut', 'select', { options: ['Disponible', 'Loué', 'En travaux', 'Vendu'] })] },
  { key: 'baux', name: 'Baux', description: 'Contrats de location et échéances.', icon: 'forms', sectors: ['REAL_ESTATE'], fields: [
    f('locataire', 'Locataire', 'text', { required: true }), f('bien', 'Bien', 'text', { required: true }), f('debut', 'Début', 'date', { required: true }), f('fin', 'Fin', 'date'),
    f('loyer', 'Loyer', 'money', { required: true }), f('garantie', 'Garantie versée', 'money'), f('telephone', 'Téléphone', 'phone')] },
  // Transport
  { key: 'vehicules', name: 'Véhicules', description: 'Flotte, documents et échéances.', icon: 'product', sectors: ['TRANSPORT', 'MINING', 'CONSTRUCTION', 'DISTRIBUTION'], fields: [
    f('immatriculation', 'Immatriculation', 'text', { required: true }), f('modele', 'Marque et modèle', 'text'), f('chauffeur', 'Chauffeur attitré', 'text'),
    f('assurance', 'Fin d’assurance', 'date'), f('controle', 'Fin du contrôle technique', 'date'), f('kilometrage', 'Kilométrage', 'number', { unit: 'km' })] },
  { key: 'trajets', name: 'Trajets', description: 'Voyages, livraisons et courses.', icon: 'kanban', sectors: ['TRANSPORT'], fields: [
    f('date', 'Date', 'date', { required: true }), f('vehicule', 'Véhicule', 'text', { required: true }), f('depart', 'Départ', 'text'), f('arrivee', 'Arrivée', 'text'),
    f('passagers', 'Passagers / colis', 'number'), f('recette', 'Recette', 'money'), f('carburant', 'Carburant', 'number', { unit: 'L' })] },
  // ONG
  { key: 'beneficiaires', name: 'Bénéficiaires', description: 'Personnes et ménages suivis.', icon: 'teams', sectors: ['NGO', 'PUBLIC_SECTOR'], fields: [
    f('nom', 'Nom', 'text', { required: true }), f('localite', 'Localité', 'text'), f('menage', 'Taille du ménage', 'number'), f('telephone', 'Téléphone', 'phone'),
    f('programme', 'Programme', 'text'), f('vulnerabilite', 'Vulnérabilité', 'select', { options: ['Faible', 'Moyenne', 'Élevée'] })] },
  { key: 'dons', name: 'Dons & subventions', description: 'Engagements des donateurs.', icon: 'billing', sectors: ['NGO'], fields: [
    f('donateur', 'Donateur', 'text', { required: true }), f('montant', 'Montant', 'money', { required: true }), f('date', 'Date', 'date'), f('projet', 'Projet financé', 'text'), f('affecte', 'Affecté', 'boolean')] },
  // Services financiers
  { key: 'credits', name: 'Crédits', description: 'Prêts accordés et échéances.', icon: 'billing', sectors: ['FINANCIAL_SERVICES'], fields: [
    f('membre', 'Membre / client', 'text', { required: true }), f('montant', 'Montant accordé', 'money', { required: true }), f('taux', 'Taux', 'number', { unit: '%' }),
    f('debut', 'Date de décaissement', 'date'), f('echeance', 'Dernière échéance', 'date'), f('statut', 'Statut', 'select', { options: ['En cours', 'En retard', 'Soldé', 'Contentieux'] })] },
  // Services, BTP et transversal
  { key: 'projets', name: 'Projets & chantiers', description: 'Budget, responsable, avancement.', icon: 'kanban', sectors: ['SERVICES', 'CONSTRUCTION', 'NGO', 'PUBLIC_SECTOR', 'OTHER'], fields: [
    f('nom', 'Projet / chantier', 'text', { required: true }), f('client', 'Client / bailleur', 'text'), f('responsable', 'Responsable', 'text'), f('debut', 'Début', 'date'), f('fin', 'Fin prévue', 'date'),
    f('budget', 'Budget', 'money'), f('avancement', 'Avancement', 'number', { unit: '%' }), f('statut', 'Statut', 'select', { options: ['À démarrer', 'En cours', 'Suspendu', 'Terminé'] })] },
  { key: 'contrats', name: 'Contrats', description: 'Contrats clients, fournisseurs ou partenaires.', icon: 'forms', sectors: 'all', fields: [
    f('objet', 'Objet', 'text', { required: true }), f('partie', 'Cocontractant', 'text', { required: true }), f('debut', 'Début', 'date'), f('fin', 'Fin', 'date'),
    f('montant', 'Montant', 'money'), f('renouvellement', 'Reconduction tacite', 'boolean'), f('notes', 'Notes', 'textarea')] },
  { key: 'personnel', name: 'Personnel', description: 'Dossiers du personnel.', icon: 'user', sectors: 'all', fields: [
    f('nom', 'Nom complet', 'text', { required: true }), f('poste', 'Poste', 'text'), f('telephone', 'Téléphone', 'phone'), f('embauche', 'Date d’embauche', 'date'),
    f('contrat', 'Type de contrat', 'select', { options: ['CDI', 'CDD', 'Journalier', 'Stage', 'Consultant'] }), f('salaire', 'Salaire de base', 'money')] },
  { key: 'equipements', name: 'Équipements', description: 'Parc d’équipements, garanties et entretiens.', icon: 'settings', sectors: 'all', fields: [
    f('designation', 'Désignation', 'text', { required: true }), f('numero_serie', 'Numéro de série', 'text'), f('emplacement', 'Emplacement', 'text'), f('achat', 'Date d’achat', 'date'),
    f('valeur', 'Valeur d’achat', 'money'), f('prochain_entretien', 'Prochain entretien', 'date'), f('etat', 'État', 'select', { options: ['En service', 'En panne', 'En réparation', 'Réformé'] })] }
];

export function templatesForSector(sector: SectorKey) {
  return REGISTER_TEMPLATES.filter((template) => template.sectors === 'all' || template.sectors.includes(sector));
}

/** Registres installés automatiquement à la création d'une entreprise de ce secteur. */
export function starterTemplates(sector: SectorKey) {
  return REGISTER_TEMPLATES.filter((template) => template.sectors !== 'all' && template.sectors.includes(sector));
}
