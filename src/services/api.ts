// In-memory session token (never persisted to localStorage or sessionStorage)
let sessionToken: string | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setSessionToken(token: string | null) {
  sessionToken = token;
}

export function getSessionToken(): string | null {
  return sessionToken;
}

export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorizedHandler = fn;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (sessionToken) {
    headers.set('Authorization', `Bearer ${sessionToken}`);
  }
  if (options.body && typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });

  if (res.status === 401 && sessionToken && !url.includes('/api/auth/login') && !url.includes('/api/auth/change-password')) {
    setSessionToken(null);
    onUnauthorizedHandler?.();
  }

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    let errorMsg = `Request failed (${res.status})`;
    let errorCode: string | undefined;
    if (contentType.includes('application/json')) {
      try {
        const data = await res.json();
        errorMsg = data.error || errorMsg;
        errorCode = data.code;
      } catch {
        // ignore parse failure
      }
    }
    throw new ApiError(errorMsg, res.status, errorCode);
  }

  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return undefined as T;
}

export async function apiDownload(url: string, fallbackFilename: string): Promise<void> {
  const headers = new Headers();
  if (sessionToken) {
    headers.set('Authorization', `Bearer ${sessionToken}`);
  }
  const res = await fetch(url, { headers });
  if (res.status === 401 && sessionToken) {
    setSessionToken(null);
    onUnauthorizedHandler?.();
  }
  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
    try {
      const data = await res.json();
      msg = data.error || msg;
    } catch {
      // ignore
    }
    throw new ApiError(msg, res.status);
  }

  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const filename = match?.[1] || fallbackFilename;

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

export async function apiFetchBlob(
  url: string,
  fallbackFilename: string,
): Promise<{ blob: Blob; filename: string }> {
  const headers = new Headers();
  if (sessionToken) {
    headers.set('Authorization', `Bearer ${sessionToken}`);
  }
  const res = await fetch(url, { headers });
  if (res.status === 401 && sessionToken) {
    setSessionToken(null);
    onUnauthorizedHandler?.();
  }
  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
    try {
      const data = await res.json();
      msg = data.error || msg;
    } catch {
      // ignore
    }
    throw new ApiError(msg, res.status);
  }

  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const filename = match?.[1] || fallbackFilename;
  const blob = await res.blob();
  return { blob, filename };
}

