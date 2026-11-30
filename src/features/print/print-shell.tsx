import { rootDb } from '@/lib/db';
import { PrintActions } from './print-actions';

export type PrintOrganization = Awaited<ReturnType<typeof loadPrintOrganization>>;

export async function loadPrintOrganization(organizationId: string) {
  return rootDb.organization.findUniqueOrThrow({
    where: { id: organizationId },
    select: { name: true, legalName: true, taxId: true, rccm: true, idNat: true, address: true, phone: true, email: true, logo: true, city: true, vatRegistered: true }
  });
}

/**
 * Mise en page A4 d'un document imprimable : en-tête avec logo et identité légale,
 * pied de page avec mentions. « Imprimer » permet aussi d'enregistrer en PDF.
 */
export function PrintShell({ organization, title, subtitle, children, narrow = false }: { organization: PrintOrganization; title: string; subtitle?: string; children: React.ReactNode; narrow?: boolean }) {
  const legal = [organization.rccm && `RCCM ${organization.rccm}`, organization.idNat && `Id. Nat. ${organization.idNat}`, organization.taxId && `NIF ${organization.taxId}`].filter(Boolean).join(' · ');
  return (
    <div className='print-page min-h-screen bg-neutral-100 py-6 text-neutral-900 print:bg-white print:py-0'>
      <style>{`@media print { @page { size: ${narrow ? '80mm auto' : 'A4'}; margin: ${narrow ? '4mm' : '14mm'}; } .print-hide { display: none !important; } }`}</style>
      <PrintActions />
      <article className={`mx-auto bg-white shadow-sm print:shadow-none ${narrow ? 'w-[80mm] p-4 text-xs' : 'w-full max-w-[210mm] p-10 text-sm'}`}>
        <header className={`flex ${narrow ? 'flex-col items-center text-center' : 'items-start justify-between'} gap-4 border-b border-neutral-300 pb-4`}>
          <div className={`flex ${narrow ? 'flex-col items-center' : 'items-center'} gap-3`}>
            {organization.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={organization.logo} alt='' className={narrow ? 'h-10 w-auto' : 'h-14 w-auto max-w-40 object-contain'} />
            ) : null}
            <div>
              <div className='text-base font-semibold'>{organization.legalName ?? organization.name}</div>
              <div className='text-neutral-600'>{[organization.address, organization.city].filter(Boolean).join(', ')}</div>
              <div className='text-neutral-600'>{[organization.phone, organization.email].filter(Boolean).join(' · ')}</div>
            </div>
          </div>
          <div className={narrow ? '' : 'text-right'}>
            <div className={narrow ? 'text-sm font-semibold uppercase' : 'text-xl font-semibold uppercase tracking-wide'}>{title}</div>
            {subtitle ? <div className='text-neutral-600'>{subtitle}</div> : null}
          </div>
        </header>
        <div className='py-5'>{children}</div>
        <footer className='border-t border-neutral-300 pt-3 text-center text-[10px] text-neutral-500'>
          {legal ? <div>{legal}</div> : null}
          <div>Document généré par Aulia Flow</div>
        </footer>
      </article>
    </div>
  );
}

export function money(amount: number, currency: string) {
  const decimals = currency === 'CDF' ? 0 : 2;
  const symbol = { CDF: 'FC', USD: '$', EUR: '€', XAF: 'FCFA', ZAR: 'R' }[currency] ?? currency;
  return `${new Intl.NumberFormat('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(amount)} ${symbol}`;
}

export const date = (value: Date) => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(value);
