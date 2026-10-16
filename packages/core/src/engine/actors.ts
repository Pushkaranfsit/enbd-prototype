import { DEFAULT_ROLES, DEFAULT_STAFF } from './rbac';
import type { Actor, ActorRole, StaffUser } from './types';

export type AdminUser = StaffUser;

/** Fictional staff (default assignments). The live assignments are in state.rbac.users. */
export const ADMIN_USERS: AdminUser[] = DEFAULT_STAFF;

export const ROLE_LABEL: Record<ActorRole, string> = {
  ...(Object.fromEntries(DEFAULT_ROLES.map((r) => [r.id, r.name])) as Record<string, string>),
  customer: 'Customer',
  presenter: 'Presenter',
  system: 'System',
  external: 'External (simulated)',
} as Record<ActorRole, string>;

export function adminActor(u: AdminUser): Actor {
  return { id: u.id, name: u.name, role: u.roleId, surface: 'admin' };
}

export const SEED_ACTOR: Actor = { id: 'SYS-SEED', name: 'Demo data seed', role: 'system', surface: 'seed' };
export const SYSTEM_ACTOR: Actor = { id: 'SYS', name: 'Platform (simulated)', role: 'system', surface: 'system' };
export const EXTERNAL_ACTOR: Actor = { id: 'EXT', name: 'Simulated external event', role: 'external', surface: 'system' };
export const RECON_JOB_ACTOR: Actor = { id: 'SYS-RECON', name: 'Reconciliation job (simulated)', role: 'system', surface: 'system' };
export const SCHEDULER_ACTOR: Actor = { id: 'SYS-JOBS', name: 'Job scheduler (simulated)', role: 'system', surface: 'system' };

export function presenterActor(surface: 'mobile' | 'admin'): Actor {
  return { id: `PRESENTER-${surface}`, name: 'Presenter (simulation control)', role: 'presenter', surface };
}

export function customerActor(id: string, name: string): Actor {
  return { id, name, role: 'customer', surface: 'mobile' };
}
