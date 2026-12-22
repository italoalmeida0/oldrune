// Content-hashed static asset URL helper (populated at Vite dev/build time via __OSRS_ASSET_HASHES__).
// Ensures browsers & Cloudflare CDN always fetch the exact current .glb / manifest.json / wiki-data.json revision.

declare const __OSRS_ASSET_HASHES__: Record<string, string> | undefined;
declare const __OSRS_BUILD_HASH__: string | undefined;

const ASSET_HASHES: Readonly<Record<string, string>> =
  typeof __OSRS_ASSET_HASHES__ !== 'undefined' && __OSRS_ASSET_HASHES__ ? __OSRS_ASSET_HASHES__ : {};

const BUILD_HASH: string =
  typeof __OSRS_BUILD_HASH__ !== 'undefined' && typeof __OSRS_BUILD_HASH__ === 'string'
    ? __OSRS_BUILD_HASH__
    : '';

/**
 * Appends `?v=<8-char-sha256>` (per-file content hash, falling back to build hash) to a static asset path.
 * Preserves existing query parameters / hash fragments and avoids duplicating an explicit `v=` parameter.
 */
export function versionedAssetUrl(path: string): string {
  if (!path || path.startsWith('data:') || path.startsWith('blob:')) {
    return path;
  }

  const hashIdx = path.indexOf('#');
  const fragment = hashIdx >= 0 ? path.slice(hashIdx) : '';
  const withoutHash = hashIdx >= 0 ? path.slice(0, hashIdx) : path;

  const qIdx = withoutHash.indexOf('?');
  const rawPathname = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash;
  const query = qIdx >= 0 ? withoutHash.slice(qIdx + 1) : '';

  if (query && /(?:^|&)v=/.test(query)) {
    return path;
  }

  const normalizedKey = rawPathname.startsWith('/') ? rawPathname : `/${rawPathname}`;
  const hash = ASSET_HASHES[normalizedKey] ?? BUILD_HASH;
  if (!hash) {
    return path;
  }

  const nextQuery = query
    ? `${query}&v=${encodeURIComponent(hash)}`
    : `v=${encodeURIComponent(hash)}`;
  return `${rawPathname}?${nextQuery}${fragment}`;
}

export function getAssetHash(path: string): string | undefined {
  const clean = path.split('#')[0].split('?')[0];
  const normalizedKey = clean.startsWith('/') ? clean : `/${clean}`;
  return ASSET_HASHES[normalizedKey];
}
