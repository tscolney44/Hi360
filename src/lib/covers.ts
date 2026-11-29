const APPLE_SIZE = /\/\d+x\d+(?:bb|sr)?(?:-\d+)?\.(?:jpg|jpeg|png|webp)$/i;

/**
 * Returns an image URL at roughly `size` px.
 * - Uses a thumbnail column if the sheet has one (small sizes only).
 * - Apple CDN links carry the size in the path, so we rewrite it.
 * - Anything else is returned unchanged. Replace this one function when covers
 *   move to Cloudflare (e.g. image resizing) and every screen picks it up.
 */
export function coverUrl(url: string | null, size: number, thumb?: string | null): string | null {
  if (thumb && size <= 400) return thumb;
  if (!url) return null;
  if (/mzstatic\.com/i.test(url) && APPLE_SIZE.test(url)) {
    return url.replace(APPLE_SIZE, `/${size}x${size}bb.jpg`);
  }
  return url;
}
