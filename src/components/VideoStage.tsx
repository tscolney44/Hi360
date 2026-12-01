import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { enterFullscreen, exitFullscreen, fullscreenElement } from '../lib/fullscreen';
import { ensureVideoPlaying, usePlayer, videoEl } from '../state/player';
import { Icon } from './Icon';
import { Controls, SeekBar } from './PlayerControls';

/**
 * The music video, shown at its own aspect ratio. There are no browser controls: the player's own
 * buttons drive it. Tap the video to reveal the full-screen button; in full screen the same
 * controls appear on top of the picture.
 */
export function VideoStage({ title, subtitle }: { title: string; subtitle: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const aspect = usePlayer((s) => s.videoAspect);
  const buffering = usePlayer((s) => s.buffering);
  const [fs, setFs] = useState(false);
  const [ui, setUi] = useState(false);

  const show = () => {
    setUi(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setUi(false), 3200);
  };

  useEffect(() => {
    const h = host.current;
    if (!h) return;
    h.appendChild(videoEl);
    ensureVideoPlaying();
    return () => {
      if (videoEl.parentNode === h) h.removeChild(videoEl);
    };
  }, []);

  useEffect(() => {
    const onChange = () => {
      const on = fullscreenElement() === stage.current;
      setFs(on);
      if (on) show();
      else setUi(false);
    };
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
      window.clearTimeout(timer.current);
    };
  }, []);

  const toggleFs = () => {
    if (fs) void exitFullscreen();
    else if (stage.current) void enterFullscreen(stage.current, videoEl);
  };

  return (
    <div
      ref={stage}
      className={`video-stage ${fs ? 'fs' : ''} ${ui ? 'ui' : ''}`}
      style={{ '--ar': aspect } as CSSProperties}
      onClick={() => (ui && fs ? setUi(false) : show())}
      onDoubleClick={toggleFs}
    >
      <div className="vs-host" ref={host} />
      {buffering && <span className="spin big vs-spin" />}
      <button type="button" className="vs-fs" aria-label="Full screen" onClick={(e) => { e.stopPropagation(); toggleFs(); }}>
        <Icon name="expand" size={20} />
      </button>
      {fs && (
        <div className="vs-overlay" onClick={(e) => { e.stopPropagation(); show(); }} onPointerMove={show}>
          <div className="vs-top">
            <button type="button" className="ibtn" aria-label="Exit full screen" onClick={() => void exitFullscreen()}>
              <Icon name="collapse" size={24} />
            </button>
            <div className="vs-titles">
              <div className="vs-title">{title}</div>
              <div className="vs-sub">{subtitle}</div>
            </div>
          </div>
          <div className="vs-bottom">
            <SeekBar inline />
            <Controls compact />
          </div>
        </div>
      )}
    </div>
  );
}

/** The same video element, shown small inside the mini player / player bar. */
export function VideoThumb({ className }: { className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const aspect = usePlayer((s) => s.videoAspect);
  useEffect(() => {
    const h = host.current;
    if (!h) return;
    h.appendChild(videoEl);
    ensureVideoPlaying();
    return () => {
      if (videoEl.parentNode === h) h.removeChild(videoEl);
    };
  }, []);
  return <div ref={host} className={`video-thumb ${className ?? ''}`} style={{ '--ar': aspect } as CSSProperties} />;
}
