import crypto from 'node:crypto';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getVaultSecret(): string {
  const configured = process.env.VAULT_SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_FALLBACK_SECRET;
}

function getPartnerPin(): string {
  const configured = process.env.PARTNER_MASTER_PIN?.trim();
  return configured && configured.length >= 4 ? configured : '1234';
}

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyVaultPasscode(inputPasscode: string, clientPan: string): {
  valid: boolean;
  method: 'PAN' | 'PARTNER_PIN' | null;
} {
  const cleaned = inputPasscode.trim().toUpperCase();
  if (!cleaned) return { valid: false, method: null };

  if (safeCompare(cleaned, clientPan.trim().toUpperCase())) {
    return { valid: true, method: 'PAN' };
  }

  const partnerPin = getPartnerPin().toUpperCase();
  if (safeCompare(cleaned, partnerPin)) {
    return { valid: true, method: 'PARTNER_PIN' };
  }

  return { valid: false, method: null };
}

export function createVaultToken(clientId: number, ttlMs = 30 * 60 * 1000): {
  token: string;
  expiresAt: number;
} {
  const expiresAt = Date.now() + ttlMs;
  const payload = `${clientId}.${expiresAt}`;
  const sig = crypto.createHmac('sha256', getVaultSecret()).update(payload).digest('hex');
  return {
    token: `${payload}.${sig}`,
    expiresAt,
  };
}

export function verifyVaultToken(token: string | undefined, expectedClientId: number): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [clientIdStr, expiresAtStr, providedSig] = parts;
  const clientId = Number.parseInt(clientIdStr, 10);
  const expiresAt = Number.parseInt(expiresAtStr, 10);

  if (!Number.isFinite(clientId) || !Number.isFinite(expiresAt)) return false;
  if (clientId !== expectedClientId) return false;
  if (Date.now() > expiresAt) return false;

  const payload = `${clientIdStr}.${expiresAtStr}`;
  const expectedSig = crypto.createHmac('sha256', getVaultSecret()).update(payload).digest('hex');
  return safeCompare(providedSig, expectedSig);
}
