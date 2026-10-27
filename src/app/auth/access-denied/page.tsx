'use client';


export default function AccessDeniedPage() {
  return (
    <main className='mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 px-6'>
      <h1 className='text-2xl font-semibold'>Accès non provisionné</h1>
      <p className='text-muted-foreground'>Aucun compte actif ne correspond à ces informations. Le DG crée le compte Manager ; le Manager crée les comptes de l’équipe et leur transmet un identifiant et un PIN provisoire.</p>
      <form action='/api/auth/sign-out' method='post'><button className='bg-primary text-primary-foreground w-fit rounded-md px-4 py-2 text-sm font-medium'>Se déconnecter</button></form>
    </main>
  );
}
