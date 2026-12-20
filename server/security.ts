import crypto from 'crypto';
import type { Request } from 'express';

const SESSION_SECRET_BUFFER = (() => {
  const envSecret = process.env.CMS_SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  return crypto.randomBytes(32);
})();

const revokedTokenIds = new Map<string, number>();

export interface SessionPayload {
  sub: number; // user id
  jti: string;
  iat: number;
  iatMs?: number;
  exp: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const original = Buffer.from(originalHex, 'hex');
    if (derived.length !== original.length) return false;
    return crypto.timingSafeEqual(derived, original);
  } catch {
    return false;
  }
}

export function signSessionToken(userId: number, ttlHours = 12): { token: string; exp: number } {
  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const exp = nowSec + Math.max(1, Math.min(168, ttlHours)) * 3600;
  const payload: SessionPayload = {
    sub: userId,
    jti: crypto.randomBytes(16).toString('hex'),
    iat: nowSec,
    iatMs: nowMs,
    exp,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET_BUFFER)
    .update(encoded)
    .digest('base64url');
  return { token: `${encoded}.${sig}`, exp };
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;
  const encoded = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET_BUFFER)
    .update(encoded)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload || typeof payload.sub !== 'number' || typeof payload.exp !== 'number') return null;
    if (payload.exp <= nowSec) return null;
    if (revokedTokenIds.has(payload.jti)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function revokeSessionToken(payload: SessionPayload): void {
  const nowSec = Math.floor(Date.now() / 1000);
  // Periodically prune expired revoked tokens
  for (const [jti, exp] of revokedTokenIds.entries()) {
    if (exp <= nowSec) revokedTokenIds.delete(jti);
  }
  revokedTokenIds.set(payload.jti, payload.exp);
}

export function generateTempResetToken(): string {
  return crypto.randomBytes(6).toString('hex').toUpperCase();
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function safeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}
