const TRACKING_PARAMS = new Set(['fbclid', 'gclid', 'igshid', 'mc_cid', 'mc_eid', 'ref_src']);

/**
 * Canonicalize external news URLs for deduplication and safe linking.
 * Rejects non-http(s) schemes (e.g. javascript:, data:) to prevent XSS.
 */
export function canonicalizeNewsUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error(`Invalid URL: "${rawUrl}"`);
  }

  const protocol = parsed.protocol.toLowerCase();
  if (protocol !== 'http:' && protocol !== 'https:') {
    throw new Error(`Unsupported URL scheme: "${protocol}"`);
  }

  parsed.protocol = protocol;
  parsed.hostname = parsed.hostname.toLowerCase();
  parsed.hash = '';

  // Remove default ports
  if ((protocol === 'http:' && parsed.port === '80') || (protocol === 'https:' && parsed.port === '443')) {
    parsed.port = '';
  }

  // Strip tracking query parameters and sort remaining params deterministically
  const keptParams: [string, string][] = [];
  for (const [key, value] of parsed.searchParams.entries()) {
    const lower = key.toLowerCase();
    if (lower.startsWith('utm_') || TRACKING_PARAMS.has(lower)) {
      continue;
    }
    keptParams.push([key, value]);
  }
  keptParams.sort(([a], [b]) => a.localeCompare(b));

  parsed.search = '';
  for (const [key, value] of keptParams) {
    parsed.searchParams.append(key, value);
  }

  // Normalize trailing slash (keep "/" for root, strip trailing "/" for non-root paths)
  if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
    parsed.pathname = parsed.pathname.replace(/\/+$/, '');
  }

  return parsed.toString();
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    canonicalizeNewsUrl(rawUrl);
    return true;
  } catch {
    return false;
  }
}
