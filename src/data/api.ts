import { API_URL } from '../config';
import type { CatalogResponse } from '../types';

export async function fetchCatalog(knownVersion?: string | null, timeoutMs = 45000): Promise<CatalogResponse> {
  const params = new URLSearchParams({ action: 'catalog' });
  if (knownVersion) params.set('v', knownVersion);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_URL}?${params.toString()}`, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`Catalog request failed (${res.status})`);
    const data = (await res.json()) as CatalogResponse;
    if (!data.ok) throw new Error(data.error || 'Catalog request failed');
    return data;
  } finally {
    clearTimeout(timer);
  }
}
