'use client';
import type { NavGroup, NavItem } from '@/types';

// Role-specific groups are chosen by the dashboard sidebar; page and API access
// is enforced separately on the server from the local PostgreSQL session.
export function useFilteredNavItems(items: NavItem[]) { return items; }
export function useFilteredNavGroups(groups: NavGroup[]) { return groups; }
