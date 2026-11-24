type SlugClient = { organization: { findUnique(args: { where: { slug: string }; select: { id: true } }): Promise<{ id: string } | null> } };

export function slugify(name: string) {
  return (
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'entreprise'
  );
}

/** Identifiant lisible et unique d'une entreprise (ex. « eau-pure-d7 », « eau-pure-d7-2 »). */
export async function uniqueOrganizationSlug(client: SlugClient, name: string) {
  const base = slugify(name);
  for (let suffix = 1; suffix < 1000; suffix += 1) {
    const candidate = suffix === 1 ? base : `${base}-${suffix}`;
    if (!(await client.organization.findUnique({ where: { slug: candidate }, select: { id: true } }))) return candidate;
  }
  return `${base}-${Date.now()}`;
}
