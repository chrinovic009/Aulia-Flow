import { z } from 'zod';

export const materialInput = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(80),
  unit: z.string().trim().min(1).max(30),
  minimumStock: z.number().min(0),
  active: z.boolean().optional()
}).strict();
