let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export async function apiRequest<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data as T;
}

export function formatRemainingTime(expiresAtIso: string): {
  label: string;
  isUrgent: boolean;
  expiringWithin24h: boolean;
  hoursRemaining: number;
  isExpired: boolean;
} {
  const diffMs = new Date(expiresAtIso).getTime() - Date.now();
  if (diffMs <= 0) {
    return {
      label: 'Expired',
      isUrgent: true,
      expiringWithin24h: false,
      hoursRemaining: 0,
      isExpired: true,
    };
  }
  const hoursRemaining = diffMs / 3600000;
  const totalMinutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const expiringWithin24h = diffMs <= 24 * 3600 * 1000;
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return {
      label: `${days}d ${remHours}h left`,
      isUrgent: false,
      expiringWithin24h: false,
      hoursRemaining,
      isExpired: false,
    };
  }
  return {
    label: hours > 0 ? `${hours}h ${minutes}m left` : `${minutes}m left`,
    isUrgent: hours < 3,
    expiringWithin24h,
    hoursRemaining,
    isExpired: false,
  };
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
