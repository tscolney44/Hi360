import { useEffect, useState } from 'react';
import { coverUrl } from './covers';
import { hashHue } from './format';

export interface Tint {
  top: string; // colour at the top of the page
  bottom: string; // darker colour it fades into
}

const cache = new Map<string, Tint>();

const fromHsl = (h: number, s: number): Tint => ({
  top: `hsl(${Math.round(h)} ${Math.round(s)}% 26%)`,
  bottom: `hsl(${Math.round(h)} ${Math.round(s * 0.85)}% 14%)`,
});

const fallback = (seed: string): Tint => fromHsl(hashHue(seed || 'x'), 38);

function rgbToHs(r: number, g: number, b: number): [number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return [h, s * 100];
}

/**
 * A page colour taken from the artist picture (average of its colourful pixels), darkened so text
 * stays readable. Falls back to a colour made from the artist name if the picture can't be read.
 */
export function useTint(url: string | null, seed: string): Tint {
  const src = url ? coverUrl(url, 120) : null;
  const [tint, setTint] = useState<Tint>(() => (src && cache.get(src)) || fallback(seed));

  useEffect(() => {
    if (!src) {
      setTint(fallback(seed));
      return;
    }
    const hit = cache.get(src);
    if (hit) {
      setTint(hit);
      return;
    }
    let live = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 24;
        c.height = 24;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 24, 24);
        const px = ctx.getImageData(0, 0, 24, 24).data;
        let r = 0, g = 0, b = 0, w = 0;
        for (let i = 0; i < px.length; i += 4) {
          const mx = Math.max(px[i], px[i + 1], px[i + 2]);
          const mn = Math.min(px[i], px[i + 1], px[i + 2]);
          const weight = mx - mn + 12; // colourful pixels count more than grey ones
          r += px[i] * weight;
          g += px[i + 1] * weight;
          b += px[i + 2] * weight;
          w += weight;
        }
        const [h, s] = rgbToHs(r / w, g / w, b / w);
        const t = fromHsl(h, Math.min(52, Math.max(14, s)));
        cache.set(src, t);
        if (live) setTint(t);
      } catch {
        /* image not readable (no CORS): keep the fallback colour */
      }
    };
    img.src = src;
    return () => {
      live = false;
    };
  }, [src, seed]);

  return tint;
}
