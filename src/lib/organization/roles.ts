import type { AppRole } from '@/lib/auth/app-access';
import { ROLE_MODULE, roleLabel, type OrganizationProfile } from '@/lib/organization/catalog';

const ASSIGNABLE: AppRole[] = ['MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT'];

/** Rôles que l'entreprise peut attribuer, selon ses modules, avec son vocabulaire. */
export function assignableRoles(organization: OrganizationProfile): { value: AppRole; label: string }[] {
  return ASSIGNABLE.filter((role) => {
    const requiredModule = ROLE_MODULE[role];
    return !requiredModule || organization.modules.includes(requiredModule);
  }).map((role) => ({ value: role, label: role === 'DEPOT' ? `Responsable ${organization.vocabulary.depot.toLowerCase()}` : roleLabel(role, organization.vocabulary) }));
}
