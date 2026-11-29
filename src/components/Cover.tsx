import { useState } from 'react';
import { coverUrl } from '../lib/covers';
import { hashHue } from '../lib/format';
import { Icon } from './Icon';

interface Props {
  url: string | null;
  thumb?: string | null;
  size?: number; // requested pixel size of the image
  alt?: string;
  seed?: string; // used for the placeholder colour
  round?: boolean;
  className?: string;
}

export function Cover({ url, thumb, size = 300, alt = '', seed = '', round, className }: Props) {
  const [failed, setFailed] = useState<string | null>(null);
  const src = coverUrl(url, size, thumb);
  const show = !!src && failed !== src;
  const hue = hashHue(seed || alt || 'x');
  return (
    <div
      className={`cover ${round ? 'round' : ''} ${className ?? ''}`}
      style={{ background: `linear-gradient(145deg, hsl(${hue} 45% 28%), hsl(${(hue + 40) % 360} 50% 14%))` }}
    >
      {show ? <img src={src!} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(src)} /> : <Icon name="note" className="cover-ph" />}
    </div>
  );
}
