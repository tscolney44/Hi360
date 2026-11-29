import { useState, type CSSProperties } from 'react';
import { isLossless, QUALITY_LABEL, QUALITY_SHORT } from '../audio/quality';
import { formatTime } from '../lib/format';
import {
  cycleRepeat, next, prev, seek, setVolume, toggle, toggleMute, toggleShuffle, usePlayer,
} from '../state/player';
import { uiStore } from '../state/ui';
import { Icon } from './Icon';
import { IconButton } from './common';

export function SeekBar({ inline }: { inline?: boolean }) {
  const time = usePlayer((s) => s.time);
  const duration = usePlayer((s) => s.duration);
  const [scrub, setScrub] = useState<number | null>(null);
  const max = duration > 0 ? duration : 0;
  const value = Math.min(scrub ?? time, max || 1);
  const pct = max > 0 ? (value / max) * 100 : 0;
  const commit = () => {
    if (scrub != null) {
      seek(scrub);
      setScrub(null);
    }
  };
  return (
    <div className={`seek ${inline ? 'inline' : ''}`}>
      <input
        type="range"
        min={0}
        max={max || 1}
        step={0.1}
        value={value}
        disabled={!max}
        aria-label="Seek"
        style={{ '--p': pct + '%' } as CSSProperties}
        onChange={(e) => setScrub(parseFloat(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
      <div className="seek-times">
        <span>{formatTime(value)}</span>
        <span>-{formatTime(Math.max(0, max - value))}</span>
      </div>
    </div>
  );
}

export function Controls({ compact }: { compact?: boolean }) {
  const playing = usePlayer((s) => s.playing);
  const buffering = usePlayer((s) => s.buffering);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const side = compact ? 20 : 24;
  const skip = compact ? 26 : 38;
  return (
    <div className={`controls ${compact ? 'compact' : ''}`}>
      <IconButton name="shuffle" label="Shuffle" active={shuffle} onClick={toggleShuffle} size={side} />
      <IconButton name="prev" label="Previous" onClick={prev} size={skip} />
      <button type="button" className="play-btn" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>
        {buffering && !playing ? <span className={`spin ${compact ? '' : 'big'}`} /> : <Icon name={playing ? 'pause' : 'play'} size={compact ? 30 : 44} />}
      </button>
      <IconButton name="next" label="Next" onClick={() => next()} size={skip} />
      <IconButton name={repeat === 'one' ? 'repeatOne' : 'repeat'} label={`Repeat ${repeat}`} active={repeat !== 'off'} onClick={cycleRepeat} size={side} />
    </div>
  );
}

export function Volume() {
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const v = muted ? 0 : volume;
  return (
    <div className="volume">
      <IconButton name={v === 0 ? 'mute' : 'volume'} label="Mute" onClick={toggleMute} size={20} />
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={v}
        aria-label="Volume"
        style={{ '--p': v * 100 + '%' } as CSSProperties}
        onChange={(e) => setVolume(parseFloat(e.target.value))}
      />
    </div>
  );
}

/** Shows the quality of the current stream; tapping it opens the manual quality picker. */
export function QualityButton({ short }: { short?: boolean }) {
  const quality = usePlayer((s) => s.quality);
  const buffering = usePlayer((s) => s.buffering);
  const manual = usePlayer((s) => s.manualQuality);
  if (!quality) return <div className="quality-row" />;
  return (
    <button type="button" className="quality-row quality-btn" aria-label="Change audio quality" onClick={() => uiStore.set({ sheet: { kind: 'quality' } })}>
      {isLossless(quality) && <img className="lossless-badge" src="./lossless.png" alt="Lossless" />}
      <span className="quality-text">
        {buffering ? 'Loading… ' : ''}
        {short ? QUALITY_SHORT[quality] : QUALITY_LABEL[quality]}
        {manual && !short ? ' · Manual' : ''}
      </span>
      <Icon name="chevronDown" size={16} />
    </button>
  );
}
