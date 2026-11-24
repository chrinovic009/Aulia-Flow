import { createHmac, randomInt } from 'node:crypto';

/** Empreinte d'un PIN provisoire, liée à l'identifiant du compte. */
export function pinHash(username: string, pin: string) {
  const secret = process.env.APP_INVITATION_PIN_SECRET;
  if (!secret || secret.length < 32)
    throw new Error('APP_INVITATION_PIN_SECRET doit contenir au moins 32 caractères.');
  return createHmac('sha256', secret).update(`${username}:${pin}`).digest('hex');
}

export function newTemporaryPin() {
  return randomInt(0, 10_000).toString().padStart(4, '0');
}
