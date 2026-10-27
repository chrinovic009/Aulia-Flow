'use client';

import { useState } from 'react';
import PageContainer from '@/components/layout/page-container';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Bar, BarChart, CartesianGrid, Legend, XAxis, YAxis } from 'recharts';
import { ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';

const hourlyData = [
  { hour: '08 h', objectif: 1800, produit: 1650, expedie: 900 },
  { hour: '09 h', objectif: 1800, produit: 1770, expedie: 1200 },
  { hour: '10 h', objectif: 1800, produit: 1810, expedie: 1450 },
  { hour: '11 h', objectif: 1800, produit: 1690, expedie: 1320 },
  { hour: '12 h', objectif: 1600, produit: 1420, expedie: 1560 },
  { hour: '13 h', objectif: 1600, produit: 1510, expedie: 1410 },
  { hour: '14 h', objectif: 1800, produit: 1750, expedie: 1600 },
  { hour: '15 h', objectif: 1800, produit: 1820, expedie: 1700 },
  { hour: '16 h', objectif: 1800, produit: 0, expedie: 1700 }
];

const hourlyConfig = {
  objectif: { label: 'Objectif', color: 'var(--chart-1)' },
  produit: { label: 'Produit', color: 'var(--chart-2)' },
  expedie: { label: 'Expédié', color: 'var(--chart-3)' }
} satisfies ChartConfig;

function ManagerMetrics({ items }: { items: { title: string; value: string; detail: string; alert?: boolean }[] }) {
  return <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4'>{items.map((item) => (
    <Card key={item.title}>
      <CardHeader><CardDescription>{item.title}</CardDescription><CardTitle className='text-2xl tabular-nums'>{item.value}</CardTitle><CardAction><Badge variant={item.alert ? 'destructive' : 'secondary'}>{item.alert ? 'À traiter' : 'Aujourd’hui'}</Badge></CardAction></CardHeader>
      <CardFooter className='text-muted-foreground text-sm'>{item.detail}</CardFooter>
    </Card>
  ))}</div>;
}

function OperationalChart() {
  return <Card><CardHeader><CardTitle>Objectif, production et expédition par heure</CardTitle><CardDescription>Unités cumulées sur le poste du jour · données de démonstration</CardDescription></CardHeader><CardContent><ChartContainer config={hourlyConfig} className='h-[320px] w-full'><BarChart accessibilityLayer data={hourlyData} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}><CartesianGrid vertical={false} /><XAxis dataKey='hour' tickLine={false} axisLine={false} /><YAxis tickLine={false} axisLine={false} width={48} /><ChartTooltip content={<ChartTooltipContent />} /><Legend /><Bar dataKey='objectif' fill='var(--color-objectif)' radius={4} /><Bar dataKey='produit' fill='var(--color-produit)' radius={4} /><Bar dataKey='expedie' fill='var(--color-expedie)' radius={4} /></BarChart></ChartContainer></CardContent></Card>;
}

function DataTable({ title, description, headers, rows }: { title: string; description: string; headers: string[]; rows: string[][] }) {
  return <Card><CardHeader><CardTitle>{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader><CardContent><Table><TableHeader><TableRow>{headers.map((header) => <TableHead key={header}>{header}</TableHead>)}</TableRow></TableHeader><TableBody>{rows.map((row) => <TableRow key={row[0]}>{row.map((cell, index) => <TableCell className={index === 0 ? 'font-medium' : undefined} key={`${row[0]}-${index}`}>{cell}</TableCell>)}</TableRow>)}</TableBody></Table></CardContent></Card>;
}

export function ManagerOperationsDashboard() {
  return <PageContainer pageTitle='Pilotage opérationnel' pageDescription='Cockpit terrain de la production et des expéditions · Données de démonstration'>
    <div className='flex flex-col gap-4'>
      <ManagerMetrics items={[
        { title: 'Production réalisée', value: '13 420 unités', detail: 'Objectif à 16 h : 16 000 unités' },
        { title: 'Expédié aujourd’hui', value: '11 140 unités', detail: '8 chargements terminés' },
        { title: 'Alertes ouvertes', value: '3 alertes', detail: '2 intrants bas · 1 attente de validation', alert: true },
        { title: 'Anomalies signalées', value: '4 incidents', detail: '3 résolus · 1 en cours', alert: true }
      ]} />
      <OperationalChart />
      <div className='grid grid-cols-1 gap-4 xl:grid-cols-2'>
        <DataTable title='Alertes à traiter' description='Éléments opérationnels nécessitant une action du Manager' headers={['Heure', 'Alerte', 'Priorité', 'Responsable']} rows={[
          ['16:12', 'Bon BS-2026-1051 en attente de validation', 'Haute', 'Logistique'],
          ['15:48', 'Stock de bouchons sous le seuil minimum', 'Haute', 'Magasin'],
          ['14:30', 'Film plastique disponible pour 1 poste', 'Moyenne', 'Production']
        ]} />
        <DataTable title='Journal des anomalies' description='Signalements des chefs d’équipe pendant le poste' headers={['Heure', 'Signalement', 'Équipe', 'État']} rows={[
          ['15:42', 'Arrêt court ligne 2 · réglage convoyeur', 'Quart A', 'Résolu'],
          ['14:16', 'Retard camion distributeur Centre', 'Expédition', 'En cours'],
          ['12:03', 'Pression d’eau instable pendant 8 min', 'Quart A', 'Résolu'],
          ['09:25', 'Étiquettes mal alignées sur lot L-261020-02', 'Qualité', 'Résolu']
        ]} />
      </div>
    </div>
  </PageContainer>;
}

export function ManagerProductionDashboard() {
  return <PageContainer pageTitle='Production & incidents' pageDescription='Lots fabriqués, arrêts de machines et disponibilité des consommables · Données fictives'>
    <div className='flex flex-col gap-4'>
      <ManagerMetrics items={[
        { title: 'Lots enregistrés', value: '12 lots', detail: '10 terminés · 2 en cours' },
        { title: 'Temps d’arrêt', value: '46 min', detail: 'Cumul des arrêts de la journée', alert: true },
        { title: 'Taux de rebuts', value: '1,8 %', detail: 'Sous le seuil d’alerte de 2,5 %' },
        { title: 'Consommables critiques', value: '2 références', detail: 'Bouchons et films plastiques', alert: true }
      ]} />
      <div className='grid grid-cols-1 gap-4 xl:grid-cols-5'><div className='xl:col-span-3'><OperationalChart /></div><div className='xl:col-span-2'><DataTable title='Consommables' description='Niveaux relevés au magasin' headers={['Intrant', 'Disponible', 'Seuil', 'État']} rows={[
        ['Préformes 1,5 L', '18 400', '8 000', 'Normal'], ['Bouchons 28 mm', '3 200', '5 000', 'Critique'], ['Film plastique', '460 kg', '500 kg', 'Bas'], ['Étiquettes 600 ml', '14 800', '6 000', 'Normal'], ['Traitement eau', '820 L', '300 L', 'Normal']
      ]} /></div></div>
      <DataTable title='Lots de production' description='Lots déclarés par le Responsable Production aujourd’hui' headers={['Lot', 'Format', 'Ligne', 'Début', 'Quantité', 'Statut']} rows={[
        ['L-261020-01', 'Bouteille 1,5 L', 'Ligne 1', '08:00', '4 800', 'Terminé'],
        ['L-261020-02', 'Bouteille 600 ml', 'Ligne 2', '08:10', '3 900', 'Terminé'],
        ['L-261020-03', 'Bouteille 350 ml', 'Ligne 3', '09:00', '0', 'Suspendu'],
        ['L-261020-04', 'Recharge', 'Ligne 4', '10:20', '1 700', 'En cours'],
        ['L-261020-05', 'Bidon 20 L', 'Ligne 5', '11:00', '820', 'Terminé']
      ]} />
      <DataTable title='Historique des arrêts' description='Pannes, coupures et interventions de maintenance' headers={['Heure', 'Ligne', 'Cause', 'Durée', 'Intervention']} rows={[
        ['15:42', 'Ligne 2', 'Réglage convoyeur', '12 min', 'Réglé par maintenance'], ['13:05', 'Ligne 3', 'Changement de moule', '24 min', 'En cours'], ['10:18', 'Ligne 1', 'Microcoupure électrique', '10 min', 'Redémarrage effectué']
      ]} />
    </div>
  </PageContainer>;
}

type Approval = { id: string; client: string; driver: string; vehicle: string; contents: string; requested: string; status: string };

export function ManagerApprovalsDashboard() {
  const [approvals, setApprovals] = useState<Approval[]>([
    { id: 'BS-2026-1051', client: 'Eau Claire Distribution', driver: 'Moussa Diallo', vehicle: 'AB 6142', contents: '2 100 unités · mixte', requested: '16:12', status: 'En attente' },
    { id: 'BS-2026-1053', client: 'Marché du Nord', driver: 'Awa Traoré', vehicle: 'AB 9381', contents: '1 800 unités · 600 ml', requested: '16:24', status: 'En attente' },
    { id: 'BS-2026-1054', client: 'Dépôt des Palmiers', driver: 'Oumar Koné', vehicle: 'AB 2510', contents: '950 unités · 20 L', requested: '16:31', status: 'En attente' }
  ]);
  const updateStatus = (id: string, status: string) => setApprovals((current) => current.map((item) => item.id === id ? { ...item, status } : item));
  return <PageContainer pageTitle='Approbations & bons de sortie' pageDescription='Contrôle Manager des mouvements de stock et des chargements · Actions de démonstration non persistées'>
    <div className='flex flex-col gap-4'>
      <ManagerMetrics items={[
        { title: 'Bons en attente', value: `${approvals.filter((item) => item.status === 'En attente').length}`, detail: 'À examiner avant le départ des camions', alert: true },
        { title: 'Délai moyen d’attente', value: '18 min', detail: 'Objectif de traitement inférieur à 15 min', alert: true },
        { title: 'Sorties validées aujourd’hui', value: '8 bons', detail: '12 840 unités expédiées' },
        { title: 'Véhicules en rotation', value: '3 camions', detail: '1 chargement en cours' }
      ]} />
      <Card><CardHeader><CardTitle>Demandes en attente de décision</CardTitle><CardDescription>Vérifier le client, le véhicule et les quantités avant d’autoriser la sortie</CardDescription></CardHeader><CardContent><Table><TableHeader><TableRow><TableHead>Bon</TableHead><TableHead>Client / chauffeur</TableHead><TableHead>Véhicule</TableHead><TableHead>Chargement</TableHead><TableHead>Demande</TableHead><TableHead>Statut</TableHead><TableHead className='text-right'>Action</TableHead></TableRow></TableHeader><TableBody>
        {approvals.map((item) => <TableRow key={item.id}><TableCell className='font-medium'>{item.id}</TableCell><TableCell>{item.client}<br /><span className='text-muted-foreground'>{item.driver}</span></TableCell><TableCell>{item.vehicle}</TableCell><TableCell>{item.contents}</TableCell><TableCell>{item.requested}</TableCell><TableCell><Badge variant={item.status === 'En attente' ? 'outline' : item.status === 'Validé' ? 'secondary' : 'destructive'}>{item.status}</Badge></TableCell><TableCell><div className='flex justify-end gap-1'>{item.status === 'En attente' && <><Button size='sm' onClick={() => updateStatus(item.id, 'Validé')}>Valider</Button><Button size='sm' variant='outline' onClick={() => updateStatus(item.id, 'À corriger')}>Corriger</Button><Button size='sm' variant='destructive' onClick={() => updateStatus(item.id, 'Rejeté')}>Rejeter</Button></>}</div></TableCell></TableRow>)}
      </TableBody></Table></CardContent><CardFooter className='text-muted-foreground text-xs'>Les actions changent uniquement l’affichage de cette démonstration. Aucune sortie réelle n’est enregistrée.</CardFooter></Card>
      <DataTable title='Historique des sorties' description='Bons traités et véhicules partis du site aujourd’hui' headers={['Bon', 'Client', 'Véhicule', 'Heure départ', 'Quantité', 'Validé par']} rows={[
        ['BS-2026-1048', 'Dépôt Central', 'AB 4521', '09:14', '3 200 unités', 'Manager'], ['BS-2026-1049', 'Réseau Sud', 'AB 7830', '11:32', '2 640 unités', 'Manager'], ['BS-2026-1050', 'Marché Central', 'AB 2194', '14:08', '1 800 unités', 'Manager']
      ]} />
    </div>
  </PageContainer>;
}

export function ManagerStockDashboard() {
  return <PageContainer pageTitle='Stocks & entrepôt' pageDescription='Disponibilité des produits finis, seuils de sécurité et emballages consignés · Données fictives'>
    <div className='flex flex-col gap-4'>
      <ManagerMetrics items={[
        { title: 'Références de produits finis', value: '5 formats', detail: 'Suivi par zone de stockage' },
        { title: 'Produits sous seuil', value: '1 référence', detail: 'Recharge 20 L à réapprovisionner', alert: true },
        { title: 'Bonbonnes consignées sorties', value: '486 unités', detail: 'Mouvements cumulés du mois' },
        { title: 'Bonbonnes vides retournées', value: '392 unités', detail: 'Taux de retour : 80,7 %' }
      ]} />
      <DataTable title='Inventaire des produits finis' description='Quantités physiques rapprochées du registre magasin' headers={['Produit', 'Zone', 'Stock physique', 'Seuil minimal', 'État']} rows={[
        ['Bouteille 1,5 L', 'Entrepôt A', '18 400 unités', '5 000 unités', 'Disponible'], ['Bouteille 600 ml', 'Entrepôt A', '22 100 unités', '6 000 unités', 'Disponible'], ['Bouteille 350 ml', 'Entrepôt B', '9 800 unités', '4 000 unités', 'Disponible'], ['Recharge', 'Entrepôt B', '2 400 unités', '3 000 unités', 'Sous seuil'], ['Bidon 20 L plein', 'Zone consignée', '1 150 unités', '500 unités', 'Disponible']
      ]} />
      <div className='grid grid-cols-1 gap-4 xl:grid-cols-2'>
        <DataTable title='Emballages consignés' description='Suivi des bonbonnes réutilisables de 20 litres' headers={['Mouvement', 'Aujourd’hui', 'Cumul du mois', 'État']} rows={[
          ['Bonbonnes pleines sorties', '86', '486', 'Suivi'], ['Bonbonnes vides retournées', '71', '392', '80,7 %'], ['Bonbonnes en circulation', '15', '94', 'À récupérer']
        ]} />
        <DataTable title='Alertes de réapprovisionnement' description='Seuils minimums à surveiller dans l’entrepôt' headers={['Référence', 'Disponible', 'Seuil', 'Action suggérée']} rows={[
          ['Recharge', '2 400 unités', '3 000 unités', 'Planifier production'], ['Bouchons 28 mm', '3 200 unités', '5 000 unités', 'Alerter approvisionnement'], ['Film plastique', '460 kg', '500 kg', 'Confirmer livraison fournisseur']
        ]} />
      </div>
    </div>
  </PageContainer>;
}

export function ManagerTeamsDashboard() {
  return <PageContainer pageTitle='Équipes & présences' pageDescription='Planning de rotation des quarts et affectations des équipes · Données fictives'>
    <div className='flex flex-col gap-4'>
      <ManagerMetrics items={[
        { title: 'Effectif planifié', value: '32 personnes', detail: '3 équipes de quart' },
        { title: 'Présents au poste', value: '29 personnes', detail: 'Taux de présence : 90,6 %' },
        { title: 'Absences signalées', value: '2 personnes', detail: '1 remplacement en attente', alert: true },
        { title: 'Postes non affectés', value: '1 poste', detail: 'Magasinier · quart de nuit', alert: true }
      ]} />
      <div className='grid grid-cols-1 gap-4 xl:grid-cols-2'>
        <DataTable title='Rotation des équipes' description='Planning des quarts sur les lignes de l’usine' headers={['Quart', 'Horaire', 'Équipe', 'Responsable', 'Lignes']} rows={[
          ['Matin', '06:00 – 14:00', 'Équipe A · 12 pers.', 'M. Kaboré', '1, 2, 4'], ['Après-midi', '14:00 – 22:00', 'Équipe B · 11 pers.', 'A. Traoré', '1, 2, 5'], ['Nuit', '22:00 – 06:00', 'Équipe C · 9 pers.', 'S. Diallo', '1, 4, 5']
        ]} />
        <DataTable title='Présences par affectation' description='Pointage du quart après-midi · 14:00 – 22:00' headers={['Poste', 'Affectés', 'Présents', 'Absents']} rows={[
          ['Opérateurs machines', '5', '5', '0'], ['Contrôle qualité', '2', '2', '0'], ['Magasiniers', '2', '1', '1'], ['Chauffeurs', '4', '3', '1'], ['Maintenance', '2', '2', '0']
        ]} />
      </div>
      <DataTable title='Affectations nominatives' description='Équipe B · postes prévus pour le quart après-midi' headers={['Agent', 'Fonction', 'Affectation', 'Présence', 'Prise de poste']} rows={[
        ['Mariam Ouédraogo', 'Opératrice', 'Ligne 1 · 1,5 L', 'Présente', '13:52'], ['Issa Diarra', 'Opérateur', 'Ligne 2 · 600 ml', 'Présent', '13:56'], ['Fatou Koné', 'Contrôle qualité', 'Contrôle lots', 'Présente', '13:49'], ['Adama Sanogo', 'Magasinier', 'Entrepôt A', 'Absent', '—'], ['Ousmane Barry', 'Chauffeur', 'Camion AB 7830', 'Présent', '13:41']
      ]} />
    </div>
  </PageContainer>;
}
