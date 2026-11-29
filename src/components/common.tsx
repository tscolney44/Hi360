import type { ReactNode } from 'react';
import { slug } from '../data/catalog';
import { artistPath, navigate } from '../lib/router';
import { Icon, type IconName } from './Icon';

export function IconButton({
  name,
  label,
  onClick,
  size = 24,
  active,
  className,
  disabled,
}: {
  name: IconName;
  label: string;
  onClick?: () => void;
  size?: number;
  active?: boolean;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`ibtn ${active ? 'active' : ''} ${className ?? ''}`}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon name={name} size={size} />
    </button>
  );
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      <div className="section-head">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Carousel({ children }: { children: ReactNode }) {
  return <div className="carousel">{children}</div>;
}

export function ScreenHeader({ title, onBack, right }: { title?: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <header className="screen-head">
      {onBack && <IconButton name="back" label="Back" onClick={onBack} className="round-btn" />}
      {title && <h1 className="screen-title">{title}</h1>}
      <div className="spacer" />
      {right}
    </header>
  );
}

export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <Icon name="note" size={40} />
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function ArtistLink({ name, className }: { name: string; className?: string }) {
  return (
    <a className={className} href={'#' + artistPath(slug(name))} onClick={(e) => e.stopPropagation()}>
      {name}
    </a>
  );
}

export function goArtist(name: string) {
  navigate(artistPath(slug(name)));
}
