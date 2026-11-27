import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const revokedTokens = new Set<string>();

function getSigningSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordHash(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function timingSafeStringMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getAdminConfigState(): {
  configured: boolean;
  hasEnvOverride: boolean;
  email: string | null;
} {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  const row = db.prepare('SELECT email FROM admin_credentials WHERE id = 1').get() as { email: string } | undefined;
  return {
    configured: Boolean(envPass || row),
    hasEnvOverride: Boolean(envPass),
    email: row?.email ?? (envPass ? 'admin@emergency-agent.local' : null),
  };
}

export function bootstrapAdmin(email: string, password: string): { ok: boolean; error?: string } {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return { ok: false, error: 'Admin passcode is managed via server environment configuration.' };
  }
  const existing = db.prepare('SELECT id FROM admin_credentials WHERE id = 1').get();
  if (existing) {
    return { ok: false, error: 'Administrator account is already claimed. Please sign in.' };
  }
  if (!email.includes('@') || email.length < 5 || email.length > 120) {
    return { ok: false, error: 'Enter a valid administrator email address.' };
  }
  if (password.length < 8 || password.length > 128) {
    return { ok: false, error: 'Passcode must be between 8 and 128 characters.' };
  }
  const hash = hashPassword(password);
  const now = new Date().toISOString();
  try {
    db.prepare('INSERT INTO admin_credentials (id, email, password_hash, created_at) VALUES (1, ?, ?, ?)').run(
      email.trim().toLowerCase(),
      hash,
      now
    );
    return { ok: true };
  } catch {
    return { ok: false, error: 'Administrator account already exists.' };
  }
}

export function verifyAdminLogin(password: string, email?: string): { ok: boolean; adminEmail?: string; error?: string } {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    if (timingSafeStringMatch(password, envPass)) {
      return { ok: true, adminEmail: email?.trim() || 'admin@emergency-agent.local' };
    }
    return { ok: false, error: 'Invalid administrator passcode.' };
  }

  const row = db.prepare('SELECT email, password_hash FROM admin_credentials WHERE id = 1').get() as
    | { email: string; password_hash: string }
    | undefined;

  if (!row) {
    return { ok: false, error: 'No administrator passcode configured yet. Complete first-run setup.' };
  }

  if (email && email.trim().toLowerCase() !== row.email.toLowerCase()) {
    return { ok: false, error: 'Administrator email does not match registered account.' };
  }

  if (!verifyPasswordHash(password, row.password_hash)) {
    return { ok: false, error: 'Invalid administrator passcode.' };
  }

  return { ok: true, adminEmail: row.email };
}

export function createSessionToken(email: string): string {
  const payload = {
    sub: email,
    role: 'admin',
    exp: Date.now() + SESSION_TTL_MS,
    jti: crypto.randomBytes(12).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): { valid: boolean; email?: string } {
  if (!token || revokedTokens.has(token)) return { valid: false };
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSigningSecret()).update(encoded).digest('base64url');
  if (!timingSafeStringMatch(sig, expectedSig)) return { valid: false };

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      sub?: string;
      role?: string;
      exp?: number;
    };
    if (parsed.role !== 'admin' || !parsed.sub || !parsed.exp || Date.now() > parsed.exp) {
      return { valid: false };
    }
    return { valid: true, email: parsed.sub };
  } catch {
    return { valid: false };
  }
}

export function revokeSessionToken(token: string): void {
  if (token) {
    revokedTokens.add(token);
  }
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim();
}

export interface AdminRequest extends Request {
  adminEmail?: string;
}

export function requireAdmin(req: AdminRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Administrator authentication required.' });
    return;
  }
  const check = verifySessionToken(token);
  if (!check.valid || !check.email) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.adminEmail = check.email;
  next();
}
