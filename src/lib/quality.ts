import { z } from 'zod';

/** Mesure saisie lors d'un contrôle qualité (pH, teneur, humidité, température…). */
export const qualityParameterSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    value: z.number().finite(),
    unit: z.string().trim().max(20).optional(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional()
  })
  .refine((item) => item.min === undefined || item.max === undefined || item.min <= item.max, {
    message: 'Le minimum dépasse le maximum.'
  });
export const qualityParametersSchema = z.array(qualityParameterSchema).min(1).max(20);
export type QualityParameter = z.infer<typeof qualityParameterSchema>;
export type QualityResultValue = 'PENDING' | 'CONFORMING' | 'NON_CONFORMING';

export function isOutOfRange(parameter: Pick<QualityParameter, 'value' | 'min' | 'max'>) {
  return (parameter.min !== undefined && parameter.value < parameter.min) || (parameter.max !== undefined && parameter.value > parameter.max);
}

/**
 * Résultat d'un contrôle : non conforme dès qu'une mesure sort de ses limites ;
 * conforme si toutes les mesures ont des limites et les respectent ; sinon on
 * garde le résultat saisi (ou « à évaluer »).
 */
export function evaluateQuality(parameters: readonly QualityParameter[], declared?: QualityResultValue): QualityResultValue {
  if (parameters.some(isOutOfRange)) return 'NON_CONFORMING';
  const allBounded = parameters.length > 0 && parameters.every((item) => item.min !== undefined || item.max !== undefined);
  if (allBounded) return 'CONFORMING';
  return declared ?? 'PENDING';
}
