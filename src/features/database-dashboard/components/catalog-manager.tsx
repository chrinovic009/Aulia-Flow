'use client';

import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleForm } from '@/components/forms/toggle-form';
import { capitalize, type ModuleKey, type Vocabulary } from '@/lib/organization/catalog';

type ProductReference = { id: string; name: string; format: string; unit: string; litersPerUnit: number | string | null; returnableContainer?: boolean; minimumStock: number; active: boolean };
type MaterialReference = { id: string; name: string; category: string; unit: string; minimumStock: number | string; active: boolean };
type CustomerReference = { id: string; name: string; phone: string | null; zone: string | null; category: string; creditLimit: string | number };
type EditingReference = {
  kind: 'product' | 'material';
  id: string;
  name: string;
  format?: string;
  litersPerUnit?: string;
  returnableContainer?: boolean;
  category?: string;
  unit: string;
  minimumStock: string;
  active: boolean;
};

async function responseError(response: Response): Promise<string> {
  const result = await response.json().catch(() => ({}));
  return typeof result.error === 'string' ? result.error : 'La demande n’a pas abouti.';
}

export function CatalogManager({ vocabulary: t, modules, currencySymbol: cs }: { vocabulary: Vocabulary; modules: ModuleKey[]; currencySymbol: string }) {
  const consignment = modules.includes('consignment');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<EditingReference | null>(null);

  const loadReferences = useCallback(async () => {
    const [productResponse, materialResponse, customerResponse] = await Promise.all([
      fetch('/api/products?includeArchived=1&limit=500', { cache: 'no-store' }),
      fetch('/api/materials?includeArchived=1', { cache: 'no-store' }),
      fetch('/api/marketing/customers', { cache: 'no-store' })
    ]);
    if (!productResponse.ok) throw new Error(await responseError(productResponse));
    if (!materialResponse.ok) throw new Error(await responseError(materialResponse));
    if (!customerResponse.ok) throw new Error(await responseError(customerResponse));
    const [productData, materialData, customers] = await Promise.all([productResponse.json(), materialResponse.json(), customerResponse.json()]);
    return { products: productData.items as ProductReference[], materials: materialData.items as MaterialReference[], customers: customers as CustomerReference[] };
  }, []);
  const catalogQuery = useQuery({ queryKey: ['manager-catalog'], queryFn: loadReferences });
  const products = catalogQuery.data?.products ?? [];
  const materials = catalogQuery.data?.materials ?? [];
  const customers = catalogQuery.data?.customers ?? [];
  const loading = catalogQuery.isPending;
  const error = actionError || (catalogQuery.error instanceof Error ? catalogQuery.error.message : '');

  async function createReference(kind: 'product' | 'material', event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());
    const body = { ...values, minimumStock: Number(values.minimumStock), ...(kind === 'product' ? { litersPerUnit: values.litersPerUnit ? Number(values.litersPerUnit) : null, returnableContainer: values.returnableContainer === 'on' } : {}) };
    setBusy(true); setActionError(''); setMessage('');
    try {
      const response = await fetch(kind === 'product' ? '/api/products' : '/api/entries/material', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
      });
      if (!response.ok) throw new Error(await responseError(response));
      form.reset();
      setMessage('Référence ajoutée au catalogue.');
      await catalogQuery.refetch();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'La création a échoué.');
    } finally { setBusy(false); }
  }

  async function createCustomer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());
    setBusy(true); setActionError(''); setMessage('');
    try {
      const response = await fetch('/api/marketing/customers', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, creditLimit: String(values.creditLimit || '0') })
      });
      if (!response.ok) throw new Error(await responseError(response));
      form.reset();
      setMessage(`${t.customer} ajouté. Il est maintenant disponible pour les commandes.`);
      await catalogQuery.refetch();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'La création a échoué.');
    } finally { setBusy(false); }
  }

  async function saveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const body = { ...values, minimumStock: Number(values.minimumStock), ...(editing.kind === 'product' ? { litersPerUnit: values.litersPerUnit ? Number(values.litersPerUnit) : null, returnableContainer: values.returnableContainer === 'on' } : {}), active: editing.active };
    setBusy(true); setActionError(''); setMessage('');
    try {
      const response = await fetch(`${editing.kind === 'product' ? '/api/products' : '/api/materials'}/${editing.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
      });
      if (!response.ok) throw new Error(await responseError(response));
      setEditing(null); setMessage('Référence modifiée.'); await catalogQuery.refetch();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'La modification a échoué.');
    } finally { setBusy(false); }
  }

  async function toggleActive(item: ProductReference | MaterialReference, kind: 'product' | 'material') {
    const action = item.active ? 'archiver' : 'réactiver';
    if (item.active && !window.confirm(`Archiver « ${item.name} » ? La référence sera conservée pour l’historique.`)) return;
    setBusy(true); setActionError(''); setMessage('');
    try {
      const response = await fetch(`${kind === 'product' ? '/api/products' : '/api/materials'}/${item.id}`, {
        method: item.active ? 'DELETE' : 'PUT',
        ...(item.active ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...item, minimumStock: Number(item.minimumStock), ...(kind === 'product' ? { litersPerUnit: (item as ProductReference).litersPerUnit === null ? null : Number((item as ProductReference).litersPerUnit) } : {}), active: true }) })
      });
      if (!response.ok) throw new Error(await responseError(response));
      setMessage(`Référence ${action === 'archiver' ? 'archivée' : 'réactivée'}.`); await catalogQuery.refetch();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : `Impossible de ${action} la référence.`);
    } finally { setBusy(false); }
  }

  function startEditing(item: ProductReference | MaterialReference, kind: 'product' | 'material') {
    setEditing({
      kind, id: item.id, name: item.name, unit: item.unit,
      minimumStock: String(item.minimumStock), active: item.active,
      ...(kind === 'product' ? { format: (item as ProductReference).format, returnableContainer: Boolean((item as ProductReference).returnableContainer), litersPerUnit: (item as ProductReference).litersPerUnit === null ? '' : String((item as ProductReference).litersPerUnit) } : { category: (item as MaterialReference).category })
    });
    setActionError(''); setMessage('');
  }

  return <div className='space-y-4'>
    <ToggleForm title={`Créer une fiche ${t.customer.toLowerCase()}`}><Card><CardHeader><CardTitle>{`Créer une fiche ${t.customer.toLowerCase()}`}</CardTitle><CardDescription>{`Les ${t.customers.toLowerCase()} enregistrés ici apparaissent dans la liste de sélection des commandes.`}</CardDescription></CardHeader><CardContent><form onSubmit={(event) => void createCustomer(event)} className='grid gap-3 sm:grid-cols-2 xl:grid-cols-3'>
      <div className='space-y-2'><Label htmlFor='manager-customer-name'>Nom</Label><Input id='manager-customer-name' name='name' required minLength={2} maxLength={160} /></div>
      <div className='space-y-2'><Label htmlFor='manager-customer-category'>Catégorie</Label><Input id='manager-customer-category' name='category' required maxLength={60} placeholder='Grossiste, détaillant, entreprise, administration…' /></div>
      <div className='space-y-2'><Label htmlFor='manager-customer-phone'>Téléphone</Label><Input id='manager-customer-phone' name='phone' type='tel' maxLength={40} /></div>
      <div className='space-y-2'><Label htmlFor='manager-customer-email'>E-mail</Label><Input id='manager-customer-email' name='email' type='email' /></div>
      <div className='space-y-2'><Label htmlFor='manager-customer-address'>Adresse</Label><Input id='manager-customer-address' name='address' maxLength={300} /></div>
      <div className='space-y-2'><Label htmlFor='manager-customer-zone'>Zone</Label><Input id='manager-customer-zone' name='zone' required maxLength={120} /></div>
      <div className='space-y-2'><Label htmlFor='manager-customer-credit'>Plafond de crédit ({cs})</Label><Input id='manager-customer-credit' name='creditLimit' type='number' min='0' step='0.01' defaultValue='0' required /></div>
      <Button type='submit' disabled={busy} className='sm:col-span-2 xl:col-span-3'>{busy ? 'Enregistrement…' : 'Ajouter'}</Button>
    </form></CardContent></Card></ToggleForm>
    <div className='grid gap-4 xl:grid-cols-2'>
      <ToggleForm title={`Créer une référence — ${t.product.toLowerCase()}`}><Card><CardHeader><CardTitle>{`Créer une référence — ${t.product.toLowerCase()}`}</CardTitle><CardDescription>Sa création n’ajoute aucune quantité en stock.</CardDescription></CardHeader><CardContent><form onSubmit={(event) => void createReference('product', event)} className='grid gap-3 sm:grid-cols-2'>
        <div className='space-y-2'><Label htmlFor='catalog-product-name'>Nom</Label><Input id='catalog-product-name' name='name' required maxLength={100} /></div>
        <div className='space-y-2'><Label htmlFor='catalog-product-format'>Format / conditionnement / qualité</Label><Input id='catalog-product-format' name='format' required maxLength={80} placeholder='Carton de 12, sac 50 kg, tonne…' /></div>
        <div className='space-y-2'><Label htmlFor='catalog-product-unit'>Unité de comptage</Label><Input id='catalog-product-unit' name='unit' required maxLength={30} placeholder='pièce, carton, tonne, litre…' /></div>
        <div className='space-y-2'><Label htmlFor='catalog-product-liters'>Volume par unité en litres (facultatif)</Label><Input id='catalog-product-liters' name='litersPerUnit' type='number' min='0.001' max='1000000' step='0.001' /><p className='text-muted-foreground text-xs'>Uniquement pour les liquides (eau, boissons, carburant…) : par exemple 18 L pour un carton de 12 bouteilles de 1,5 L. Les volumes livrés s’affichent alors dans les tableaux.</p></div>
        {consignment && <label className='flex items-start gap-2 text-sm sm:col-span-2'><input type='checkbox' name='returnableContainer' /><span>{`Vendu avec un ${t.container.toLowerCase()} réutilisable (achat avec emballage ou remplissage, suivi des retours)`}</span></label>}
        <div className='space-y-2'><Label htmlFor='catalog-product-minimum'>Seuil minimum d’alerte</Label><Input id='catalog-product-minimum' name='minimumStock' type='number' required min='0' step='1' defaultValue='0' /></div>
        <Button type='submit' disabled={busy} className='sm:col-span-2'>{busy ? 'Enregistrement…' : 'Ajouter la référence'}</Button>
      </form></CardContent></Card></ToggleForm>
      <ToggleForm title={`Créer une référence — ${t.material.toLowerCase()}`}><Card><CardHeader><CardTitle>{`Créer une référence — ${t.material.toLowerCase()}`}</CardTitle><CardDescription>Catégorie libre : emballage, carburant, réactif, pièce de rechange, fourniture ou autre.</CardDescription></CardHeader><CardContent><form onSubmit={(event) => void createReference('material', event)} className='grid gap-3 sm:grid-cols-2'>
        <div className='space-y-2'><Label htmlFor='catalog-material-name'>Nom de la référence</Label><Input id='catalog-material-name' name='name' required minLength={2} maxLength={120} /></div>
        <div className='space-y-2'><Label htmlFor='catalog-material-category'>Catégorie libre</Label><Input id='catalog-material-category' name='category' required minLength={2} maxLength={80} placeholder='Emballage' /></div>
        <div className='space-y-2'><Label htmlFor='catalog-material-unit'>Unité de stock</Label><Input id='catalog-material-unit' name='unit' required maxLength={30} placeholder='pièce, kg, rouleau, litre…' /></div>
        <div className='space-y-2'><Label htmlFor='catalog-material-minimum'>Seuil minimum d’alerte</Label><Input id='catalog-material-minimum' name='minimumStock' type='number' required min='0' step='0.001' defaultValue='0' /></div>
        <Button type='submit' disabled={busy} className='sm:col-span-2'>{busy ? 'Enregistrement…' : 'Ajouter la référence'}</Button>
      </form></CardContent></Card></ToggleForm>
    </div>

    {error && <div role='alert' className='flex flex-wrap items-center gap-3 text-destructive text-sm'><p>{error}</p><Button type='button' size='sm' variant='outline' onClick={() => void catalogQuery.refetch()}>Réessayer</Button></div>}
    {message && <p role='status' className='text-sm'>{message}</p>}

    {editing && <ToggleForm title={`Modifier ${editing.name}`}><Card><CardHeader><CardTitle>Modifier une référence</CardTitle><CardDescription>Les modifications sont enregistrées immédiatement.</CardDescription></CardHeader><CardContent><form onSubmit={(event) => void saveEdit(event)} className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>
      <div className='space-y-2'><Label htmlFor='edit-reference-name'>Nom</Label><Input id='edit-reference-name' name='name' required defaultValue={editing.name} maxLength={120} /></div>
      {editing.kind === 'product' ? <div className='space-y-2'><Label htmlFor='edit-reference-format'>Format</Label><Input id='edit-reference-format' name='format' required defaultValue={editing.format} maxLength={80} /></div> : <div className='space-y-2'><Label htmlFor='edit-reference-category'>Catégorie</Label><Input id='edit-reference-category' name='category' required defaultValue={editing.category} maxLength={80} /></div>}
      {editing.kind === 'product' && <div className='space-y-2'><Label htmlFor='edit-reference-liters'>Volume par unité en litres (facultatif)</Label><Input id='edit-reference-liters' name='litersPerUnit' type='number' min='0.001' max='1000000' step='0.001' defaultValue={editing.litersPerUnit} /><p className='text-muted-foreground text-xs'>Pour les liquides uniquement.</p></div>}
      {editing.kind === 'product' && consignment && <label className='flex items-start gap-2 text-sm'><input type='checkbox' name='returnableContainer' defaultChecked={editing.returnableContainer} /><span>{`Avec ${t.container.toLowerCase()} réutilisable`}</span></label>}
      <div className='space-y-2'><Label htmlFor='edit-reference-unit'>Unité</Label><Input id='edit-reference-unit' name='unit' required defaultValue={editing.unit} maxLength={30} /></div>
      <div className='space-y-2'><Label htmlFor='edit-reference-minimum'>Seuil minimum</Label><Input id='edit-reference-minimum' name='minimumStock' type='number' required min='0' step={editing.kind === 'product' ? '1' : '0.001'} defaultValue={editing.minimumStock} /></div>
      <div className='flex gap-2 sm:col-span-2 xl:col-span-4'><Button type='submit' disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer les modifications'}</Button><Button type='button' variant='outline' onClick={() => setEditing(null)}>Annuler</Button></div>
    </form></CardContent></Card></ToggleForm>}

    <Card><CardHeader><CardTitle>{capitalize(t.products)}</CardTitle><CardDescription>Références du catalogue. Les références archivées restent consultables dans l’historique.</CardDescription></CardHeader><CardContent><div className='hidden overflow-x-auto lg:block'><Table><TableHeader><TableRow><TableHead>{t.product}</TableHead><TableHead>Format</TableHead><TableHead>Unité</TableHead><TableHead>Volume / unité (L)</TableHead><TableHead>Seuil</TableHead><TableHead>Statut</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader><TableBody>{products.map((item) => <TableRow key={item.id}><TableCell>{item.name}</TableCell><TableCell>{item.format}</TableCell><TableCell>{item.unit}</TableCell><TableCell>{item.litersPerUnit === null ? '—' : Number(item.litersPerUnit).toLocaleString('fr-FR') + ' L'}</TableCell><TableCell>{item.minimumStock.toLocaleString('fr-FR')}</TableCell><TableCell>{item.active ? 'Actif' : 'Archivé'}</TableCell><TableCell><div className='flex gap-2'><Button type='button' size='sm' variant='outline' disabled={busy} onClick={() => startEditing(item, 'product')}>Modifier</Button><Button type='button' size='sm' variant={item.active ? 'destructive' : 'outline'} disabled={busy} onClick={() => void toggleActive(item, 'product')}>{item.active ? 'Archiver' : 'Réactiver'}</Button></div></TableCell></TableRow>)}</TableBody></Table></div><div className='space-y-3 lg:hidden'>{products.map((item) => <div key={item.id} className='space-y-2 rounded-md border p-3'><div className='font-medium break-words'>{item.name}</div><dl className='grid grid-cols-[minmax(5rem,0.8fr)_minmax(0,1.2fr)] gap-x-3 gap-y-2 text-sm'><dt className='text-muted-foreground'>Format</dt><dd className='break-words'>{item.format}</dd><dt className='text-muted-foreground'>Unité</dt><dd>{item.unit}</dd><dt className='text-muted-foreground'>Volume / unité</dt><dd>{item.litersPerUnit === null ? '—' : Number(item.litersPerUnit).toLocaleString('fr-FR') + ' L'}</dd><dt className='text-muted-foreground'>Seuil</dt><dd>{item.minimumStock.toLocaleString('fr-FR')}</dd><dt className='text-muted-foreground'>Statut</dt><dd>{item.active ? 'Actif' : 'Archivé'}</dd></dl><div className='flex flex-wrap gap-2'><Button type='button' size='sm' variant='outline' disabled={busy} onClick={() => startEditing(item, 'product')}>Modifier</Button><Button type='button' size='sm' variant={item.active ? 'destructive' : 'outline'} disabled={busy} onClick={() => void toggleActive(item, 'product')}>{item.active ? 'Archiver' : 'Réactiver'}</Button></div></div>)}</div>{!loading && !error && products.length === 0 && <p className='text-muted-foreground py-6 text-center text-sm'>Aucune référence enregistrée.</p>}</CardContent></Card>

    <Card><CardHeader><CardTitle>{capitalize(t.materials)}</CardTitle><CardDescription>Les catégories et unités sont définies par le Manager et servent au suivi des stocks.</CardDescription></CardHeader><CardContent><div className='hidden overflow-x-auto lg:block'><Table><TableHeader><TableRow><TableHead>Référence</TableHead><TableHead>Catégorie</TableHead><TableHead>Unité</TableHead><TableHead>Seuil</TableHead><TableHead>Statut</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader><TableBody>{materials.map((item) => <TableRow key={item.id}><TableCell>{item.name}</TableCell><TableCell>{item.category}</TableCell><TableCell>{item.unit}</TableCell><TableCell>{Number(item.minimumStock).toLocaleString('fr-FR')}</TableCell><TableCell>{item.active ? 'Actif' : 'Archivé'}</TableCell><TableCell><div className='flex gap-2'><Button type='button' size='sm' variant='outline' disabled={busy} onClick={() => startEditing(item, 'material')}>Modifier</Button><Button type='button' size='sm' variant={item.active ? 'destructive' : 'outline'} disabled={busy} onClick={() => void toggleActive(item, 'material')}>{item.active ? 'Archiver' : 'Réactiver'}</Button></div></TableCell></TableRow>)}</TableBody></Table></div><div className='space-y-3 lg:hidden'>{materials.map((item) => <div key={item.id} className='space-y-2 rounded-md border p-3'><div className='font-medium break-words'>{item.name}</div><dl className='grid grid-cols-[minmax(5rem,0.8fr)_minmax(0,1.2fr)] gap-x-3 gap-y-2 text-sm'><dt className='text-muted-foreground'>Catégorie</dt><dd className='break-words'>{item.category}</dd><dt className='text-muted-foreground'>Unité</dt><dd>{item.unit}</dd><dt className='text-muted-foreground'>Seuil</dt><dd>{Number(item.minimumStock).toLocaleString('fr-FR')}</dd><dt className='text-muted-foreground'>Statut</dt><dd>{item.active ? 'Actif' : 'Archivé'}</dd></dl><div className='flex flex-wrap gap-2'><Button type='button' size='sm' variant='outline' disabled={busy} onClick={() => startEditing(item, 'material')}>Modifier</Button><Button type='button' size='sm' variant={item.active ? 'destructive' : 'outline'} disabled={busy} onClick={() => void toggleActive(item, 'material')}>{item.active ? 'Archiver' : 'Réactiver'}</Button></div></div>)}</div>{!loading && !error && materials.length === 0 && <p className='text-muted-foreground py-6 text-center text-sm'>Aucune référence enregistrée.</p>}</CardContent></Card>
    <Card><CardHeader><CardTitle>{`${capitalize(t.customers)} enregistrés`}</CardTitle><CardDescription>Fiches actives, disponibles pour les commandes.</CardDescription></CardHeader><CardContent><div className='hidden overflow-x-auto lg:block'><Table><TableHeader><TableRow><TableHead>{t.customer}</TableHead><TableHead>Catégorie</TableHead><TableHead>Zone</TableHead><TableHead>Téléphone</TableHead><TableHead>Plafond de crédit</TableHead></TableRow></TableHeader><TableBody>{customers.map((item) => <TableRow key={item.id}><TableCell>{item.name}</TableCell><TableCell>{item.category}</TableCell><TableCell>{item.zone || '—'}</TableCell><TableCell>{item.phone || '—'}</TableCell><TableCell>{Number(item.creditLimit).toLocaleString('fr-FR')} {cs}</TableCell></TableRow>)}</TableBody></Table></div><div className='space-y-3 lg:hidden'>{customers.map((item) => <div key={item.id} className='space-y-2 rounded-md border p-3'><div className='font-medium break-words'>{item.name}</div><dl className='grid grid-cols-[minmax(5rem,0.8fr)_minmax(0,1.2fr)] gap-x-3 gap-y-2 text-sm'><dt className='text-muted-foreground'>Type</dt><dd className='break-words'>{item.category}</dd><dt className='text-muted-foreground'>Zone</dt><dd className='break-words'>{item.zone || '—'}</dd><dt className='text-muted-foreground'>Téléphone</dt><dd className='break-words'>{item.phone || '—'}</dd><dt className='text-muted-foreground'>Plafond</dt><dd>{Number(item.creditLimit).toLocaleString('fr-FR')} {cs}</dd></dl></div>)}</div>{!loading && !error && customers.length === 0 && <p className='text-muted-foreground py-6 text-center text-sm'>Aucune fiche enregistrée.</p>}</CardContent></Card>
    {loading && <p className='text-muted-foreground text-sm'>Chargement des références…</p>}
    <p className='text-muted-foreground text-xs'>Les références utilisées dans les mouvements ne sont pas supprimées définitivement : elles sont archivées pour conserver la traçabilité.</p>
  </div>;
}
