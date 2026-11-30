import Link from 'next/link';
import { notFound } from 'next/navigation';
import PageContainer from '@/components/layout/page-container';
import { Icons } from '@/components/icons';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireTenant } from '@/lib/auth/app-access';
import { canEditRegister, canViewRegister } from '@/lib/registers/access';
import { REGISTER_ICONS } from '@/lib/registers/fields';

export const metadata = { title: 'Registres' };
export const dynamic = 'force-dynamic';

export default async function RegistersPage() {
  const { db, organization, user } = await requireTenant();
  if (!organization.modules.includes('registers') || user.role === 'AULIA') notFound();
  const types = (
    await db.recordType.findMany({ where: { active: true }, orderBy: { name: 'asc' }, include: { _count: { select: { entries: true } } } })
  ).filter((type) => canViewRegister(user.role, type));
  return (
    <PageContainer
      pageTitle='Registres'
      pageDescription='Les fiches propres à votre activité : patients, élèves, chambres, biens, contrats, dossiers…'
      pageHeaderAction={
        user.role === 'DG' ? (
          <Link href='/dashboard/admin/registers' className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            <Icons.settings className='size-4' /> Concevoir
          </Link>
        ) : undefined
      }
    >
      {types.length === 0 ? (
        <Card className='af-rise'>
          <CardHeader>
            <CardTitle>Aucun registre pour le moment</CardTitle>
            <CardDescription>
              {user.role === 'DG'
                ? 'Créez votre premier registre à partir d’un modèle ou de zéro.'
                : 'La direction n’a pas encore partagé de registre avec votre poste.'}
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className='af-stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3'>
          {types.map((type) => {
            const Icon = Icons[(type.icon in REGISTER_ICONS ? type.icon : 'forms') as keyof typeof Icons];
            return (
              <Link key={type.id} href={`/dashboard/registers/${type.slug}`} className='group'>
                <Card className='af-metric h-full transition-transform group-hover:-translate-y-0.5'>
                  <CardHeader>
                    <div className='flex items-center gap-3'>
                      <span className='bg-primary/10 text-primary flex size-10 items-center justify-center rounded-xl'>
                        <Icon className='size-5' />
                      </span>
                      <div className='min-w-0'>
                        <CardTitle className='truncate'>{type.name}</CardTitle>
                        <CardDescription>
                          {type._count.entries} fiche{type._count.entries > 1 ? 's' : ''}
                          {canEditRegister(user.role, type) ? '' : ' · consultation'}
                        </CardDescription>
                      </div>
                    </div>
                    {type.description ? <CardDescription className='pt-2'>{type.description}</CardDescription> : null}
                  </CardHeader>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
