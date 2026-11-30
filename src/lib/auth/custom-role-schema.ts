import { z } from 'zod';

export const customRoleSchema = z.object({
  name: z.string().trim().min(2, 'Donnez un nom au rôle.').max(80),
  description: z.string().trim().max(240).optional(),
  pages: z.array(z.string()).max(200),
  restrictActions: z.boolean().optional(),
  actions: z.array(z.string()).max(100).optional()
});
