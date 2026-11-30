'use client';

import { submitOrQueue } from '@/lib/offline/client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ToggleForm } from '@/components/forms/toggle-form';
import { capitalize, type ModuleKey, type Vocabulary } from '@/lib/organization/catalog';

type Choice = { value: string; label: string; customerId?: string; dueAmount?: string; paidAmount?: string; previousPaymentAmounts?: number[]; creditSale?: boolean; refillable?: boolean };
type FormField = {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'datetime-local' | 'email' | 'tel' | 'select' | 'textarea';
  required?: boolean;
  min?: string;
  max?: string;
  step?: string;
  options?: Choice[];
};
type ShipmentOption = Choice & {
  items: { productId: string; productName: string; orderedQty: number }[];
};
type EntryForm = {
  title: string;
  description: string;
  endpoint: string;
  fields: FormField[];
  submitLabel?: string;
  shipments?: ShipmentOption[];
  payload?: (values: Record<string, FormDataEntryValue>) => Record<string, unknown>;
};
type EntryOptions = {
  products: Choice[];
  materials: Choice[];
  customers: Choice[];
  lots: Choice[];
  shipments: ShipmentOption[];
  invoices: Choice[];
  paymentModes: Choice[];
  returnConditions: Choice[];
  stockKinds: Choice[];
  preorders?: Choice[];
};

const f = (
  name: string,
  label: string,
  type: FormField['type'] = 'text',
  required = true,
  extra: Partial<FormField> = {}
): FormField => ({ name, label, type, required, ...extra });

type FormContext = { t: Vocabulary; modules: ModuleKey[]; cs: string };

const qualityParameterSlots = [1, 2, 3, 4] as const;

function getForms(section: string, role: string, options: EntryOptions, { t, modules, cs }: FormContext): EntryForm[] {
  const has = (key: ModuleKey) => modules.includes(key);
  const containerModes = [{ value: 'PURCHASE', label: `Achat avec ${t.container.toLowerCase()}` }, { value: 'REFILL', label: `Remplissage de l’${t.container.toLowerCase()} du client` }];
  const forms: Record<string, EntryForm[]> = {
    catalog: [
      {
        title: `Créer une référence — ${t.product.toLowerCase()}`,
        description:
          'Ajoutez une référence au catalogue. Cela ne crée aucune quantité en stock : les entrées sont enregistrées ensuite par les équipes.',
        endpoint: '/api/products',
        fields: [
          f('name', `Nom (${t.product.toLowerCase()})`),
          f('format', 'Format / conditionnement / qualité (ex. carton de 12, tonne, sac 50 kg)'),
          f('unit', 'Unité de comptage (pièce, carton, tonne, kg, litre…)'),
          f('minimumStock', 'Seuil minimum d’alerte', 'number', true, { min: '0', step: '1' })
        ]
      },
      {
        title: `Créer une référence — ${t.material.toLowerCase()}`,
        description:
          'La catégorie est libre : emballages, carburant, réactifs, pièces de rechange, fournitures ou toute autre référence utile.',
        endpoint: '/api/entries/material',
        fields: [
          f('name', 'Nom de la référence'),
          f('category', 'Catégorie libre (ex. emballage, carburant, maintenance)'),
          f('unit', 'Unité de stock (pièce, kg, rouleau, litre…)'),
          f('minimumStock', 'Seuil minimum d’alerte', 'number', true, { min: '0', step: '0.001' })
        ]
      }
    ],
    operations: [
      {
        title: `Planifier un objectif — ${t.operations.toLowerCase()}`,
        description: 'L’objectif est enregistré pour la date et la référence choisies.',
        endpoint: '/api/entries/production-target',
        fields: [
          f('businessDate', 'Date', 'date'),
          f('productId', t.product, 'select', true, { options: options.products }),
          f('quantity', 'Quantité visée', 'number', true, { min: '1' }),
          f('lineName', t.line, 'text', false),
          f('shiftName', 'Quart / shift', 'text', false)
        ]
      },
      {
        title: 'Clôturer la journée d’exploitation',
        description: `Vérifie que toutes les références ont été comptées (${t.depot.toLowerCase()}) et que les modes de caisse utilisés sont clôturés. Tout écart exige une justification.`,
        endpoint: '/api/manager/daily-closure',
        fields: [
          f('businessDate', 'Journée à clôturer', 'date'),
          f('justification', 'Justification des écarts (si applicable)', 'textarea', false)
        ]
      }
    ],
    approvals: [],
    teams: [
      {
        title: 'Planifier une équipe / un poste',
        description: 'Enregistrez le quart, son lieu et les personnes affectées.',
        endpoint: '/api/entries/team-shift',
        fields: [
          f('name', 'Nom du shift'),
          f('lineName', t.line, 'text', false),
          f('startsAt', 'Début', 'datetime-local'),
          f('endsAt', 'Fin', 'datetime-local'),
          f('employee', 'Chef d’équipe / responsable affecté'),
          f('assignment', 'Affectation', 'text', false)
        ]
      }
    ],
    cash: [
      {
        title: 'Facturer une commande',
        description: `Sélectionnez la commande en attente. Le système calcule le total avec le tarif actif de la référence et de la catégorie ${t.customer.toLowerCase()}, puis crée la facture et le bon de sortie. Le règlement se saisit ensuite dans Finance > Caisse.`,
        endpoint: '/api/finance/preorders/prepare',
        submitLabel: 'Créer la facture et le bon de sortie',
        fields: [f('preorderId', 'Commande à traiter', 'select', true, { options: options.preorders ?? [] })]
      },
      {
        title: 'Décider sur un bon de sortie',
        description: 'La décision tient compte des encaissements déjà saisis dans Finance > Caisse. Un encaissement complet ne vaut pas autorisation de sortie.',
        endpoint: '/api/finance/shipments/decision',
        fields: [
          f('shipmentId', 'Bon de sortie', 'select', true, { options: options.shipments }),
          f('decision', 'Décision', 'select', true, { options: [{ value: 'AUTHORIZE', label: 'Autoriser la sortie' }, { value: 'CREDIT_AUTHORIZED', label: 'Autoriser la sortie à crédit' }, { value: 'SCHEDULE', label: 'Planifier la décision' }, { value: 'REJECTED', label: 'Rejeter la demande à crédit' }] }),
          f('scheduledFor', 'Date et heure prévues', 'datetime-local', true),
          f('note', 'Note', 'textarea', false)
        ]
      },
      {
        title: 'Enregistrer un encaissement',
        description: `Associez le règlement à un ${t.customer.toLowerCase()} et à une facture ou un bon de sortie.`,
        endpoint: '/api/finance/payments',
        fields: [
          f('customerId', t.customer, 'select', true, { options: options.customers }),
          f('invoiceId', 'Facture avec solde dû', 'select', true, {
            options: [{ value: '', label: 'Sélectionner une facture' }, ...options.invoices]
          }),
          f('amount', `Montant (${cs})`, 'number', true, { min: '0.01', step: '0.01' }),
          f('mode', 'Mode de paiement', 'select', true, { options: options.paymentModes }),
          f('reference', 'Référence du paiement', 'text', false)
        ]
      },
      {
        title: 'Clôturer la caisse',
        description: 'Le système calcule le solde théorique depuis les paiements du jour.',
        endpoint: '/api/entries/cash-closure',
        fields: [
          f('businessDate', 'Date de caisse', 'date'),
          f('paymentMode', 'Mode de paiement', 'select', true, { options: options.paymentModes }),
          f('countedAmount', `Montant physiquement compté (${cs})`, 'number', true, {
            min: '0',
            step: '0.01'
          }),
          f('note', 'Note / écart constaté', 'textarea', false)
        ]
      }
    ],
    receivables: [
      {
        title: `Créer une fiche — ${t.customer.toLowerCase()}`,
        description: `Le plafond de crédit est saisi en ${cs}.`,
        endpoint: '/api/marketing/customers',
        fields: [
          f('name', `Nom du ${t.customer.toLowerCase()}`),
          f('phone', 'Téléphone', 'tel', false),
          f('email', 'E-mail', 'email', false),
          f('address', 'Adresse', 'text', false),
          f('zone', 'Zone géographique', 'text', false),
          f('category', 'Catégorie (grossiste, détaillant, entreprise…)'),
          f('creditLimit', `Plafond de crédit (${cs})`, 'number', true, { min: '0', step: '0.01' })
        ]
      },
      {
        title: 'Modifier un plafond de crédit',
        description: `Définissez le nouveau plafond autorisé en ${cs}.`,
        endpoint: '/api/entries/customer-credit-limit',
        fields: [
          f('customerId', t.customer, 'select', true, { options: options.customers }),
          f('creditLimit', `Nouveau plafond (${cs})`, 'number', true, { min: '0', step: '0.01' })
        ]
      }
    ],
    expenses: [
      {
        title: 'Enregistrer une dépense',
        description: `Les dépenses sont enregistrées en ${cs}.`,
        endpoint: '/api/entries/expense',
        fields: [
          f('category', 'Catégorie (achats, carburant, maintenance, salaires…)'),
          f('description', 'Description', 'textarea'),
          f('supplier', 'Fournisseur / bénéficiaire', 'text', false),
          f('amount', `Montant (${cs})`, 'number', true, { min: '0.01', step: '0.01' }),
          f('invoiceRef', 'Référence de facture', 'text', false),
          f('spentAt', 'Date', 'date')
        ]
      }
    ],
    lots: [
      {
        title: `Déclarer un ${t.lot.toLowerCase()}`,
        description:
          `Le numéro est généré automatiquement ; le stock est transmis (${t.depot.toLowerCase()}) après validation de la réception.`,
        endpoint: '/api/production/lots',
        fields: [
          f('startedAt', 'Date et heure de début', 'datetime-local'),
          f('lineName', t.line),
          f('shiftName', 'Quart / poste'),
          f('productId', t.product, 'select', true, { options: options.products }),
          f('quantity', 'Quantité totale (conformes + rebuts)', 'number', true, { min: '1' }),
          f('rejected', 'Rebuts / pertes inclus dans le total', 'number', false, { min: '0' }),
          f('materialId', `${t.material} consommé 1 (facultatif)`, 'select', false, {
            options: [{ value: '', label: 'Aucun' }, ...options.materials]
          }),
          f('materialQuantity', 'Quantité consommée 1', 'number', false, {
            min: '0',
            step: '0.001'
          }),
          f('materialId2', `${t.material} consommé 2 (facultatif)`, 'select', false, {
            options: [{ value: '', label: 'Aucun' }, ...options.materials]
          }),
          f('materialQuantity2', 'Quantité consommée 2', 'number', false, {
            min: '0',
            step: '0.001'
          }),
          f('materialId3', `${t.material} consommé 3 (facultatif)`, 'select', false, {
            options: [{ value: '', label: 'Aucun' }, ...options.materials]
          }),
          f('materialQuantity3', 'Quantité consommée 3', 'number', false, {
            min: '0',
            step: '0.001'
          })
        ]
      }
    ],
    inputs: [
      {
        title: 'Demander un réapprovisionnement',
        description: `La demande est transmise au responsable ${t.depot.toLowerCase()}.`,
        endpoint: '/api/entries/supply-request',
        fields: [
          f('materialId', t.material, 'select', true, { options: options.materials }),
          f('quantity', 'Quantité demandée', 'number', true, { min: '0.001', step: '0.001' }),
          f('note', 'Commentaire', 'textarea', false)
        ]
      }
    ],
    quality: [
      {
        title: `Enregistrer un ${t.qualityCheck.toLowerCase()}`,
        description: 'Indiquez les paramètres mesurés et, si vous les connaissez, les limites acceptables : le résultat est calculé automatiquement si toutes les mesures ont des limites.',
        endpoint: '/api/entries/quality-check',
        fields: [
          f('subject', 'Objet contrôlé (ex. eau traitée, minerai fosse B, lot de farine)'),
          f('checkedAt', 'Date et heure', 'datetime-local'),
          ...qualityParameterSlots.flatMap((slot) => [
            f(`param${slot}Name`, `Paramètre ${slot}${slot > 1 ? ' (facultatif)' : ''}`, 'text', slot === 1),
            f(`param${slot}Value`, `Valeur ${slot}`, 'number', slot === 1, { step: 'any' }),
            f(`param${slot}Unit`, `Unité ${slot}`, 'text', false),
            f(`param${slot}Min`, `Minimum acceptable ${slot}`, 'number', false, { step: 'any' }),
            f(`param${slot}Max`, `Maximum acceptable ${slot}`, 'number', false, { step: 'any' })
          ]),
          f('result', 'Résultat (si aucune limite saisie)', 'select', false, {
            options: [
              { value: 'CONFORMING', label: 'Conforme' },
              { value: 'NON_CONFORMING', label: 'Non conforme' },
              { value: 'PENDING', label: 'À évaluer' }
            ]
          }),
          f('note', 'Note', 'textarea', false)
        ],
        payload: (values) => ({
          subject: values.subject,
          checkedAt: values.checkedAt ? new Date(String(values.checkedAt)).toISOString() : undefined,
          parameters: qualityParameterSlots
            .map((slot) => ({
              name: String(values[`param${slot}Name`] ?? '').trim(),
              value: values[`param${slot}Value`] === '' || values[`param${slot}Value`] === undefined ? null : Number(values[`param${slot}Value`]),
              unit: String(values[`param${slot}Unit`] ?? '').trim() || undefined,
              min: values[`param${slot}Min`] ? Number(values[`param${slot}Min`]) : undefined,
              max: values[`param${slot}Max`] ? Number(values[`param${slot}Max`]) : undefined
            }))
            .filter((item) => item.name && item.value !== null),
          ...(values.result ? { result: values.result } : {}),
          ...(values.note ? { note: values.note } : {})
        })
      }
    ],
    maintenance: [
      {
        title: 'Déclarer un arrêt ou une panne',
        description: 'Enregistrez l’équipement ou le poste concerné, le motif, l’heure de début et de fin.',
        endpoint: '/api/entries/machine-downtime',
        fields: [
          f('lineName', `${t.line} / équipement`),
          f('reason', 'Motif (panne, électricité, entretien, manque d’intrant…)'),
          f('startedAt', 'Début', 'datetime-local'),
          f('endedAt', 'Fin', 'datetime-local', false),
          f('note', 'Note', 'textarea', false)
        ]
      }
    ],
    'finished-goods': [
      {
        title: 'Réceptionner un approvisionnement fournisseur',
        description: `L’entrée augmente le stock réel (${t.materials.toLowerCase()}).`,
        endpoint: '/api/entries/material-receipt',
        fields: [
          f('materialId', t.material, 'select', true, { options: options.materials }),
          f('quantity', 'Quantité reçue', 'number', true, { min: '0.001', step: '0.001' }),
          f('unitCostBase', `Coût unitaire réel (${cs})`, 'number', true, { min: '0.01', step: '0.01' }),
          f('supplier', 'Fournisseur'),
          f('reference', 'Bon / facture fournisseur', 'text', false)
        ]
      }
    ],
    dispatch: [
      {
        title: 'Enregistrer un véhicule et son chauffeur',
        description: 'Ajoutez un véhicule de flotte ou de transport externe.',
        endpoint: '/api/entries/fleet-vehicle',
        fields: [
          f('plate', 'Plaque d’immatriculation'),
          f('driverName', 'Nom du chauffeur'),
          f('phone', 'Téléphone', 'tel', false)
        ]
      },
      {
        title: 'Planifier un transfert entre sites',
        description: 'Saisissez le lieu de départ et le lieu de destination.',
        endpoint: '/api/entries/depot-transfer',
        fields: [
          f('productId', t.product, 'select', true, { options: options.products }),
          f('quantity', 'Quantité', 'number', true, { min: '1' }),
          f('fromLocation', 'Lieu de départ'),
          f('toLocation', 'Lieu de destination'),
          f('plannedAt', 'Date planifiée', 'datetime-local')
        ]
      }
    ],
    orders: [
      {
        title: `Saisir une commande — ${t.customer.toLowerCase()}`,
        description: has('consignment')
          ? `Pour les références avec ${t.container.toLowerCase()}, choisissez entre l’achat avec emballage et le remplissage de celui apporté par le ${t.customer.toLowerCase()}. La commande suit le circuit Finance puis ${t.depot}.`
          : `La commande suit le circuit Finance puis ${t.depot}.`,
        endpoint: '/api/marketing/preorders',
        fields: [
          f('customerId', t.customer, 'select', true, { options: [...options.customers, { value: '__WALK_IN__', label: `${t.customer} de passage — vente au comptoir` }] }),
          f('walkInName', `Nom du ${t.customer.toLowerCase()} de passage`, 'text', true),
          f('walkInPhone', 'Téléphone', 'tel', true),
          f('walkInAddress', 'Adresse', 'text', true),
          f('recipientName', 'Personne destinataire', 'text', false),
          f('recipientPhone', 'Téléphone du destinataire', 'tel', false),
          f('recipientAddress', 'Adresse de livraison / point de distribution', 'text', false),
          f('productId', `${t.product} 1`, 'select', true, { options: options.products }),
          f('quantity', 'Quantité 1', 'number', true, { min: '1' }),
          f('containerMode1', 'Type d’opération — référence 1', 'select', false, { options: containerModes }),
          f('productId2', `${t.product} 2 (facultatif)`, 'select', false, { options: options.products }),
          f('quantity2', 'Quantité 2', 'number', false, { min: '1' }),
          f('containerMode2', 'Type d’opération — référence 2', 'select', false, { options: containerModes }),
          f('productId3', `${t.product} 3 (facultatif)`, 'select', false, { options: options.products }),
          f('quantity3', 'Quantité 3', 'number', false, { min: '1' }),
          f('containerMode3', 'Type d’opération — référence 3', 'select', false, { options: containerModes }),
          f('shippingMode', 'Mode d’expédition', 'select', true, {
            options: [
              { value: 'DELIVERY', label: 'Livraison par l’entreprise' },
              { value: 'PICKUP', label: `Enlèvement par le ${t.customer.toLowerCase()}` }
            ]
          }),
          f('creditSale', 'Mode de règlement', 'select', true, { options: [{ value: 'false', label: 'Comptant' }, { value: 'true', label: 'À crédit' }] }),
          f('requestedFor', 'Date de livraison souhaitée', 'date', false),
          f('note', 'Commentaire', 'textarea', false)
        ]
      }
    ],
    clients: [
      {
        title: `Créer une fiche ${t.customer.toLowerCase()} ou prospect`,
        description: 'Ajoutez les coordonnées et la zone de vente.',
        endpoint: '/api/marketing/customers',
        fields: [
          f('name', 'Nom'),
          f('phone', 'Téléphone', 'tel', false),
          f('email', 'E-mail', 'email', false),
          f('address', 'Adresse', 'text', false),
          f('zone', 'Zone géographique'),
          f('category', 'Catégorie (grossiste, détaillant, entreprise…)'),
          f('creditLimit', `Plafond de crédit (${cs})`, 'number', true, { min: '0', step: '0.01' })
        ]
      }
    ],
    pricing: [
      {
        title: 'Créer un tarif spécial',
        description: has('consignment')
          ? `Définissez un prix par référence et catégorie de ${t.customer.toLowerCase()} ; pour les références consignées, un prix distinct pour l’achat avec emballage ou le remplissage. Montants en ${cs}.`
          : `Définissez un prix par référence et catégorie de ${t.customer.toLowerCase()}. Montants en ${cs}.`,
        endpoint: '/api/entries/tariff',
        fields: [
          f('productId', t.product, 'select', true, { options: options.products }),
          f('containerMode', 'Tarif pour', 'select', false, { options: containerModes }),
          f('customerType', `Catégorie exacte du ${t.customer.toLowerCase()} (ou TOUS)`),
          f('unitPrice', `Prix unitaire (${cs})`, 'number', true, { min: '0.01', step: '0.01' }),
          f('validFrom', 'Valide à partir du', 'date'),
          f('validUntil', 'Fin de validité', 'date', false),
          f('customerId', `${t.customer} spécifique (facultatif)`, 'select', false, {
            options: [
              { value: '', label: 'Toute la catégorie' },
              ...options.customers
            ]
          })
        ]
      },
      {
        title: 'Enregistrer une campagne promotionnelle',
        description: 'Saisissez les dates, la zone et le budget réel de la campagne.',
        endpoint: '/api/entries/campaign',
        fields: [
          f('name', 'Nom de la campagne'),
          f('zone', 'Zone ciblée', 'text', false),
          f('startsAt', 'Début', 'date'),
          f('endsAt', 'Fin', 'date', false),
          f('budget', `Budget (${cs})`, 'number', false, { min: '0', step: '0.01' }),
          f('targetQty', 'Volume cible', 'number', false, { min: '0' })
        ]
      }
    ],
    receipts: [
      {
        title: `Valider une réception — ${t.lot.toLowerCase()}`,
        description: options.lots.length
          ? `La liste contient les ${t.lots.toLowerCase()} terminés et pas encore réceptionnés. Confirmez les quantités réellement reçues ; le stock est crédité automatiquement.`
          : `Aucun ${t.lot.toLowerCase()} terminé n’est en attente. L’équipe ${t.operationsTeam.toLowerCase()} doit d’abord l’enregistrer ; il apparaîtra ensuite ici.`,
        endpoint: '/api/depot/receipts',
        fields: [
          f('lotId', `${t.lot} à réceptionner`, 'select', true, {
            options: options.lots.length
              ? options.lots
              : [{ value: '', label: 'Rien à réceptionner' }]
          }),
          f('acceptedQty', 'Quantité acceptée', 'number', true, { min: '0' }),
          f('rejectedQty', 'Quantité rejetée / abîmée', 'number', false, { min: '0' }),
          f('location', 'Zone / emplacement'),
          f('visualNote', 'Note de contrôle visuel', 'textarea', false)
        ]
      }
    ],
    loading: [
      {
        title: 'Pointer le chargement au quai',
        description:
          'Sélectionnez le bon pour afficher ses références, puis saisissez les quantités réellement chargées.',
        endpoint: '/api/entries/depot-loading',
        shipments: options.shipments,
        fields: [
          f('shipmentId', 'Bon de sortie', 'select', true, { options: options.shipments }),
          f('vehicle', 'Plaque du véhicule'),
          f('driver', 'Nom du chauffeur'),
          f('departureAt', 'Heure de départ', 'datetime-local')
        ]
      }
    ],
    returns: [
      {
        title: 'Enregistrer les retours et la casse',
        description:
          `Pour un remplissage, enregistrez ici les ${t.containers.toLowerCase()} vides réutilisables rapportés et indiquez la référence de commande dans la note. Les contenants à réformer sont suivis séparément.`,
        endpoint: '/api/entries/depot-return',
        fields: [
          f('customerId', t.customer, 'select', true, { options: options.customers }),
          f('containerProductId', `Référence (${t.container.toLowerCase()})`, 'select', true, { options: options.products.filter((item) => item.refillable) }),
          f('reusableQty', `${capitalize(t.containers)} réutilisables`, 'number', true, { min: '0' }),
          f('damagedContainerQty', `${capitalize(t.containers)} abîmés / cassés`, 'number', true, { min: '0' }),
          f('damagedProductId', `${t.product} cassé (si applicable)`, 'select', false, {
            options: [{ value: '', label: 'Aucun' }, ...options.products]
          }),
          f('damagedQty', 'Quantité cassée', 'number', false, { min: '0' }),
          f('reference', 'Référence commande CMD / note', 'text', false)
        ]
      }
    ],
    closing: [
      {
        title: 'Effectuer l’inventaire physique',
        description:
          'Le stock théorique est calculé depuis les mouvements enregistrés dans la base.',
        endpoint: '/api/entries/inventory-count',
        fields: [
          f('kind', 'Type de stock', 'select', true, { options: options.stockKinds }),
          f('productId', `${t.product} (si applicable)`, 'select', false, {
            options: [{ value: '', label: 'Non applicable' }, ...options.products]
          }),
          f('materialId', `${t.material} (si applicable)`, 'select', false, {
            options: [{ value: '', label: 'Non applicable' }, ...options.materials]
          }),
          f('physicalQty', 'Quantité comptée', 'number', true, { min: '0', step: '0.001' }),
          f('damagedQty', 'Casse déclarée', 'number', false, { min: '0', step: '0.001' }),
          f('businessDate', 'Date du comptage', 'date')
        ]
      }
    ],
    stock: [
      {
        title: `Ajouter une entrée au stock (${t.depot.toLowerCase()})`,
        description: has('production')
          ? `Enregistrez ici les ${t.materials.toLowerCase()} reçus. Les ${t.finishedGoods.toLowerCase()} entrent par la réception des ${t.lots.toLowerCase()}.`
          : `Enregistrez ici les ${t.materials.toLowerCase()} reçus.`,
        endpoint: '/api/entries/depot-stock-entry',
        fields: [
          f('materialId', t.material, 'select', true, {
            options: options.materials
          }),
          f('quantity', 'Quantité entrée', 'number', true, {
            min: '0.001',
            step: '0.001'
          }),
          f('unitCostBase', `Coût unitaire réel (${cs}, facultatif)`, 'number', false, { min: '0.01', step: '0.01' }),
          f('location', 'Zone / emplacement', 'text', false),
          f('note', 'Référence / commentaire', 'textarea', false)
        ]
      }
    ]
  };
  if (section === 'approvals' && role === 'MANAGER')
    return [
      ...forms.approvals,
      {
        title: 'Autoriser exceptionnellement un bon de sortie',
        description:
          'Cette dérogation autorise le chargement hors circuit habituel. Le motif est conservé dans le journal d’audit.',
        endpoint: '/api/entries/manager-shipment-approval',
        fields: [
          f('shipmentId', 'Bon de sortie', 'select', true, { options: options.shipments }),
          f('reason', 'Motif / contrôle effectué', 'textarea')
        ]
      }
    ];
  if (section === 'sales' && role === 'FINANCE') return forms.cash.slice(0, 2);
  if (section === 'cash' && role === 'FINANCE') return forms.cash.slice(2);
  if (section === 'receivables' && role === 'FINANCE') return forms.receivables;
  if (section === 'inputs' && role === 'LOGISTICS') return [forms['finished-goods'][0]];
  if (section === 'stock' && role === 'DEPOT') return forms.stock;
  if (section === 'stock') return [];
  return forms[section] ?? [];
}

export function EntryForms({
  section,
  appRole,
  options,
  vocabulary,
  modules,
  currencySymbol
}: {
  section: string;
  appRole: string;
  options: EntryOptions;
  vocabulary: Vocabulary;
  modules: ModuleKey[];
  currencySymbol: string;
}) {
  if (section === 'catalog' && appRole !== 'MANAGER') return null;
  const forms = getForms(section, appRole, options, { t: vocabulary, modules, cs: currencySymbol });
  if (!forms.length) return null;
  return (
    <div className='space-y-4'>
      {forms.map((form) => (
        <EntryFormCard key={form.title} form={form} currencySymbol={currencySymbol} />
      ))}
    </div>
  );
}

function EntryFormCard({ form, currencySymbol }: { form: EntryForm; currencySymbol: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [selectedShipmentId, setSelectedShipmentId] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedPaymentCustomerId, setSelectedPaymentCustomerId] = useState('');
  const [selectedDecision, setSelectedDecision] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [selectedPaymentInvoice, setSelectedPaymentInvoice] = useState<Choice | null>(null);
  const [confirmRepeatedPayment, setConfirmRepeatedPayment] = useState(false);
  const [selectedShippingMode, setSelectedShippingMode] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<Record<string, string>>({});
  const paymentKey = useRef<string | null>(null);
  const paymentFingerprint = useRef<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const formData = new FormData(formElement);
    const values: Record<string, FormDataEntryValue> = Object.fromEntries(formData.entries());
    let body = form.payload
      ? form.payload(values)
      : Object.fromEntries(
          Object.entries(values)
            .filter(([, value]) => value !== '')
            .map(([key, value]) => {
              const field = form.fields.find((item) => item.name === key);
              const decimalStringFields = [
                'amount',
                'partialAmount',
                'creditLimit',
                'unitPrice',
                'unitCostBase',
                'countedAmount',
                'budget'
              ];
              return [
                key,
                field?.type === 'number' && !decimalStringFields.includes(key)
                  ? Number(value || 0)
                  : value
              ];
            })
        );
    if (form.endpoint === '/api/marketing/preorders') {
      const requestedFor = values.requestedFor ? `${values.requestedFor}T12:00:00.000Z` : undefined;
      const items = [1, 2, 3]
        .map((slot) => ({
          productId: values[slot === 1 ? 'productId' : `productId${slot}`],
          containerMode: values[`containerMode${slot}`] === 'REFILL' ? 'REFILL' : 'PURCHASE',
          quantity: Number(values[slot === 1 ? 'quantity' : `quantity${slot}`] || 0)
        }))
        .filter((item) => item.productId && item.quantity > 0);
      body = {
        ...(values.customerId === '__WALK_IN__'
          ? { walkInCustomer: { name: values.walkInName, phone: values.walkInPhone, address: values.walkInAddress } }
          : { customerId: values.customerId }),
        items,
        shippingMode: values.shippingMode,
        creditSale: values.customerId === '__WALK_IN__' ? false : values.creditSale === 'true',
        ...(values.customerId !== '__WALK_IN__' && values.recipientName ? { recipientName: values.recipientName } : {}),
        ...(values.customerId !== '__WALK_IN__' && values.recipientAddress ? { recipientAddress: values.recipientAddress } : {}),
        ...(values.customerId !== '__WALK_IN__' && values.recipientPhone ? { recipientPhone: values.recipientPhone } : {}),
        ...(requestedFor ? { requestedFor } : {}),
        ...(values.note ? { note: values.note } : {})
      };
    }
    if (form.endpoint === '/api/production/lots') {
      body = {
        productId: values.productId,
        lineName: values.lineName,
        shiftName: values.shiftName,
        quantity: Number(values.quantity || 0),
        rejected: Number(values.rejected || 0),
        startedAt: new Date(String(values.startedAt)).toISOString(),
        consumptions: [1, 2, 3].map((slot) => ({ materialId: values[slot === 1 ? 'materialId' : `materialId${slot}`], quantity: Number(values[slot === 1 ? 'materialQuantity' : `materialQuantity${slot}`] || 0) })).filter((item) => item.materialId && item.quantity > 0)
      };
    }
    if (form.endpoint === '/api/entries/depot-loading') {
      const shipment = form.shipments?.find((item) => item.value === values.shipmentId);
      body = {
        shipmentId: values.shipmentId,
        vehicle: values.vehicle,
        driver: values.driver,
        departureAt: values.departureAt,
        items:
          shipment?.items.map((item) => ({
            productId: item.productId,
            loadedQty: Number(formData.get(`loadedQty:${item.productId}`) || 0)
          })) ?? []
      };
    }
    if (form.endpoint === '/api/finance/payments' && !values.invoiceId) {
      setError('Sélectionnez une facture avec un solde dû pour rattacher cet encaissement.');
      return;
    }
    if (form.endpoint === '/api/finance/payments') {
      const selectedInvoice = form.fields.find((field) => field.name === 'invoiceId')?.options?.find((option) => option.value === values.invoiceId);
      const amountWasPreviouslyRecorded = selectedInvoice?.previousPaymentAmounts?.some((amount) => amount === Number(values.amount));
      if (amountWasPreviouslyRecorded && !confirmRepeatedPayment) {
        setError('Ce montant a déjà été enregistré sur cette facture. Confirmez qu’il s’agit bien d’un nouveau règlement distinct.');
        return;
      }
      body = { ...body, confirmRepeatedAmount: Boolean(amountWasPreviouslyRecorded && confirmRepeatedPayment) };
    }
    if (form.endpoint === '/api/finance/shipments/decision') {
      const scheduleValue = String(values.scheduledFor ?? '');
      body = {
        ...body,
        ...(scheduleValue ? { scheduledFor: new Date(scheduleValue).toISOString() } : {})
      };
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (form.endpoint === '/api/finance/payments') {
        const reference = paymentReference || makePaymentReference();
        setPaymentReference(reference);
        body = { ...body, reference };
        const fingerprint = JSON.stringify(body);
        if (!paymentKey.current || paymentFingerprint.current !== fingerprint) {
          paymentKey.current = crypto.randomUUID();
          paymentFingerprint.current = fingerprint;
        }
        headers['Idempotency-Key'] = paymentKey.current;
      }
      const endpoint = form.endpoint;
      // Saisies terrain et encaissements : gardées sur l'appareil sans réseau, puis rejouées sans doublon.
      const offlineCapable = endpoint.startsWith('/api/entries/') || endpoint === '/api/finance/payments';
      let queued = false;
      if (offlineCapable) {
        const result = await submitOrQueue({
          url: endpoint,
          method: 'POST',
          body,
          label: form.title,
          idempotencyKey: headers['Idempotency-Key'] ?? crypto.randomUUID()
        });
        if (result.status === 'queued') queued = true;
        else if (!result.ok)
          throw new Error((result.json as { error?: string }).error ?? `L’API a répondu avec l’erreur HTTP ${result.httpStatus}. Consultez les journaux du serveur.`);
      } else {
        if (!navigator.onLine) throw new Error('Cette décision demande le réseau : elle s’appuie sur l’état à jour des stocks et des crédits.');
        const response = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify(body)
        });
        const responseText = await response.text();
        let data: { error?: string } = {};
        try {
          data = JSON.parse(responseText) as { error?: string };
        } catch {
          data = {};
        }
        if (!response.ok) throw new Error(data.error ?? `L’API a répondu avec l’erreur HTTP ${response.status}. Consultez les journaux du serveur.`);
      }
      formElement.reset();
      setSelectedShipmentId('');
      setSelectedCustomerId('');
      setSelectedShippingMode('');
      setSelectedProductIds({});
      setSelectedDecision('');
      setPaymentAmount('');
      setSelectedPaymentInvoice(null);
      setConfirmRepeatedPayment(false);
      setSelectedPaymentCustomerId('');
      if (form.endpoint === '/api/finance/payments') setPaymentReference(makePaymentReference());
      paymentKey.current = null;
      paymentFingerprint.current = null;
      setMessage(queued ? 'Pas de réseau : saisie gardée sur cet appareil, elle sera envoyée automatiquement.' : 'Enregistrement effectué.');
      if (!queued) router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Enregistrement impossible.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ToggleForm title={form.title}>
      <Card>
        <CardHeader>
          <CardTitle>{form.title}</CardTitle>
          <CardDescription>{form.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>
            {form.fields.map((field) => {
              const isPreorder = form.endpoint === '/api/marketing/preorders';
              const orderModeMatch = field.name.match(/^containerMode([1-3])$/);
              const isTariffMode = form.endpoint === '/api/entries/tariff' && field.name === 'containerMode';
              const modeProductField = orderModeMatch
                ? Number(orderModeMatch[1]) === 1 ? 'productId' : `productId${orderModeMatch[1]}`
                : isTariffMode ? 'productId' : '';
              const selectedModeProduct = modeProductField
                ? form.fields.find((item) => item.name === modeProductField)?.options?.find((option) => option.value === selectedProductIds[modeProductField])
                : undefined;
              if ((isPreorder && orderModeMatch) || isTariffMode) {
                if (!selectedModeProduct?.refillable) return null;
              }
              if (isPreorder && ['walkInName', 'walkInPhone', 'walkInAddress'].includes(field.name) && selectedCustomerId !== '__WALK_IN__') return null;
              if (isPreorder && ['recipientName', 'recipientPhone', 'recipientAddress'].includes(field.name) && (!selectedCustomerId || selectedCustomerId === '__WALK_IN__' || selectedShippingMode !== 'DELIVERY')) return null;
              if (isPreorder && ['creditSale'].includes(field.name) && selectedCustomerId === '__WALK_IN__') return null;
              const isDeliveryRecipientField = isPreorder && ['recipientName', 'recipientPhone', 'recipientAddress'].includes(field.name);
              const isWalkInField = isPreorder && ['walkInName', 'walkInPhone', 'walkInAddress'].includes(field.name);
              const isFinanceDecision = form.endpoint === '/api/finance/shipments/decision';
              const isFinancePayment = form.endpoint === '/api/finance/payments';
              const decisionShipment = isFinanceDecision
                ? form.fields.find((entry) => entry.name === 'shipmentId')?.options?.find((option) => option.value === selectedShipmentId)
                : undefined;
              const paidAmount = Number(decisionShipment?.paidAmount ?? 0);
              const dueAmount = Number(decisionShipment?.dueAmount ?? 0);
              if (isFinanceDecision && field.name === 'scheduledFor' && selectedDecision !== 'SCHEDULE') return null;
              if (isFinancePayment && field.name === 'shipmentId') return null;
              const required = (isPreorder && orderModeMatch || isTariffMode) ? true : isDeliveryRecipientField ? selectedShippingMode === 'DELIVERY' : isWalkInField ? true : field.required;
              const conditionalRequired = isFinanceDecision && field.name === 'paymentMode' ? ['PAID', 'PARTIAL'].includes(selectedDecision) : isFinanceDecision && field.name === 'partialAmount' ? selectedDecision === 'PARTIAL' : required;

              return (
                <div key={field.name} className='space-y-2'>
                  <Label htmlFor={`${form.endpoint}-${field.name}`}>
                    {field.label}
                    {required ? ' *' : ''}
                  </Label>
                  {field.type === 'select' ? (
                    <select
                      key={form.endpoint === '/api/finance/payments' && ['invoiceId', 'shipmentId'].includes(field.name) ? `${field.name}-${selectedPaymentCustomerId}` : field.name}
                      id={`${form.endpoint}-${field.name}`}
                      name={field.name}
                      required={conditionalRequired}
                      onChange={(event) => {
                        if (field.name === 'shipmentId') setSelectedShipmentId(event.target.value);
                        if (isFinanceDecision && field.name === 'decision') setSelectedDecision(event.target.value);
                        if (isPreorder && field.name === 'customerId') setSelectedCustomerId(event.target.value);
                        if ((isPreorder || form.endpoint === '/api/entries/tariff') && /^productId(2|3)?$/.test(field.name)) {
                          setSelectedProductIds((previous) => ({ ...previous, [field.name]: event.target.value }));
                        }
                        if (form.endpoint === '/api/finance/payments' && field.name === 'customerId') setSelectedPaymentCustomerId(event.target.value);
                        if (isFinancePayment && field.name === 'invoiceId') {
                          const selected = field.options?.find((option) => option.value === event.target.value);
                          setPaymentAmount(selected?.dueAmount ?? '');
                          setSelectedPaymentInvoice(selected ?? null);
                          setConfirmRepeatedPayment(false);
                          if (!paymentReference) setPaymentReference(makePaymentReference());
                        }
                        if (isPreorder && field.name === 'shippingMode') setSelectedShippingMode(event.target.value);
                      }}
                      className='border-input bg-background h-9 w-full rounded-md border px-3 text-sm'
                    >
                      <option value=''>Sélectionner…</option>
                      {field.options
                        ?.filter((option) => {
                          const isPaymentReference = isFinancePayment && field.name === 'invoiceId';
                          const isDecisionType = isFinanceDecision && field.name === 'decision';
                          if (isDecisionType) {
                            if (!decisionShipment) return false;
                            if (option.value === 'AUTHORIZE' && !(dueAmount <= 0 || paidAmount > 0)) return false;
                            if (option.value === 'CREDIT_AUTHORIZED' && !(decisionShipment.creditSale && paidAmount <= 0 && dueAmount > 0)) return false;
                            if (option.value === 'REJECTED' && !(decisionShipment.creditSale && paidAmount <= 0 && dueAmount > 0)) return false;
                          }
                          return !isPaymentReference || !selectedPaymentCustomerId || !option.customerId || option.customerId === selectedPaymentCustomerId;
                        })
                        .map((option) => (
                          <option key={`${field.name}-${option.value}`} value={option.value}>
                            {isFinanceDecision && option.value === 'AUTHORIZE' && dueAmount > 0
                              ? `Autoriser avec un solde restant de ${dueAmount.toLocaleString('fr-FR')} ${currencySymbol}`
                              : option.label}
                          </option>
                        ))}
                    </select>
                  ) : field.type === 'textarea' ? (
                    <textarea
                      id={`${form.endpoint}-${field.name}`}
                      name={field.name}
                      required={conditionalRequired}
                      maxLength={1000}
                      className='border-input bg-background min-h-20 w-full rounded-md border px-3 py-2 text-sm'
                    />
                  ) : (
                    <Input
                      id={`${form.endpoint}-${field.name}`}
                      name={field.name}
                      type={field.type ?? 'text'}
                      required={conditionalRequired}
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      value={isFinancePayment && field.name === 'amount' ? paymentAmount : isFinancePayment && field.name === 'reference' ? paymentReference : undefined}
                      onChange={isFinancePayment && field.name === 'amount' ? (event) => { setPaymentAmount(event.target.value); setConfirmRepeatedPayment(false); } : isFinancePayment && field.name === 'reference' ? (event) => setPaymentReference(event.target.value) : undefined}
                      placeholder={isFinancePayment && field.name === 'reference' ? 'Générée automatiquement' : undefined}
                    />
                  )}
                  {isFinanceDecision && field.name === 'decision' && selectedDecision === 'SCHEDULE' && (
                    <p className='text-muted-foreground text-xs'>Le bon reste en attente jusqu’à la décision Finance; cette date est enregistrée comme échéance de traitement.</p>
                  )}
                  {isFinanceDecision && field.name === 'decision' && decisionShipment && (
                    <p className='text-muted-foreground text-xs sm:col-span-2'>Déjà encaissé : {paidAmount.toLocaleString('fr-FR')} {currencySymbol} · Reste dû : {dueAmount.toLocaleString('fr-FR')} {currencySymbol} · {decisionShipment.creditSale ? 'Vente à crédit' : 'Vente comptant'}.</p>
                  )}
                  {isFinancePayment && field.name === 'amount' && (
                    <div className='space-y-1'>
                      {selectedPaymentInvoice && <p className='text-muted-foreground text-xs'>Déjà encaissé : {Number(selectedPaymentInvoice.paidAmount ?? 0).toLocaleString('fr-FR')} {currencySymbol} · Solde restant : {Number(selectedPaymentInvoice.dueAmount ?? 0).toLocaleString('fr-FR')} {currencySymbol}.</p>}
                      <p className='text-muted-foreground text-xs'>Le montant se préremplit avec le solde restant. Vous pouvez le réduire pour enregistrer un acompte.</p>
                      {selectedPaymentInvoice?.previousPaymentAmounts?.includes(Number(paymentAmount)) && paymentAmount !== '' && (
                        <label className='flex items-start gap-2 text-sm'>
                          <input type='checkbox' checked={confirmRepeatedPayment} onChange={(event) => setConfirmRepeatedPayment(event.target.checked)} />
                          <span>Je confirme qu’il s’agit d’un nouveau règlement distinct du paiement déjà enregistré du même montant.</span>
                        </label>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {form.endpoint === '/api/entries/depot-loading' &&
              form.shipments
                ?.find((item) => item.value === selectedShipmentId)
                ?.items.map((item) => (
                  <div key={item.productId} className='space-y-2'>
                    <Label htmlFor={`loadedQty-${item.productId}`}>
                      {item.productName} — commandé : {item.orderedQty}
                    </Label>
                    <Input
                      id={`loadedQty-${item.productId}`}
                      name={`loadedQty:${item.productId}`}
                      type='number'
                      min='0'
                      max={item.orderedQty}
                      step='1'
                      required
                    />
                  </div>
                ))}
            {error && (
              <p role='alert' className='text-destructive text-sm sm:col-span-2 xl:col-span-3'>
                {error}
              </p>
            )}
            {message && (
              <p role='status' className='text-sm sm:col-span-2 xl:col-span-3'>
                {message}
              </p>
            )}
            <div className='sm:col-span-2 xl:col-span-3'>
              <Button type='submit' disabled={busy}>
                {busy ? 'Traitement…' : form.submitLabel ?? 'Enregistrer'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </ToggleForm>
  );
}

function makePaymentReference() {
  const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  return `ENC-${date}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}
