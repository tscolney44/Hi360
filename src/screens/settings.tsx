import { useEffect, useRef, useState } from 'react';
import { EQ_BANDS, EQ_PRESETS } from '../audio/engine';
import { engine } from '../audio';
import { QUALITY_LABEL } from '../audio/quality';
import { Empty, ScreenHeader, Section } from '../components/common';
import { Icon } from '../components/Icon';
import { APP_VERSION } from '../config';
import { formatBytes } from '../lib/format';
import { goBack, segments } from '../lib/router';
import { useStore } from '../lib/store';
import { clearLyricsCache } from '../lyrics/cache';
import { catalogStore, resetCatalogCache, syncCatalog } from '../state/catalog';
import { clearDownloads, downloadsTotalBytes, useDownloads } from '../state/downloads';
import { exportLibrary, importLibrary } from '../state/library';
import { settingsStore, useSettings } from '../state/settings';
import { toast } from '../state/ui';
import type { QualityPref } from '../types';

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)}>
      <i />
    </button>
  );
}

function SettingRow({ title, hint, children, href }: { title: string; hint?: string; children?: React.ReactNode; href?: string }) {
  const body = (
    <>
      <div className="setting-text">
        <div className="setting-title">{title}</div>
        {hint && <div className="setting-hint">{hint}</div>}
      </div>
      {children}
      {href && <Icon name="chevronRight" size={20} />}
    </>
  );
  return href ? <a className="setting" href={href}>{body}</a> : <div className="setting">{body}</div>;
}

const QUALITY_OPTIONS: { value: QualityPref; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'aac96', label: QUALITY_LABEL.aac96 },
  { value: 'aac256', label: QUALITY_LABEL.aac256 },
  { value: 'flac16', label: QUALITY_LABEL.flac16 },
  { value: 'flac24', label: QUALITY_LABEL.flac24 },
];

export function SettingsScreen() {
  const s = useSettings((x) => x);
  const dlCount = useDownloads((x) => Object.keys(x.items).length);
  const cat = useStore(catalogStore, (x) => x);
  const [usage, setUsage] = useState<string>('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => {
      if (e.usage != null) setUsage(`${formatBytes(e.usage)}${e.quota ? ` of ${formatBytes(e.quota)}` : ''}`);
    }).catch(() => undefined);
  }, [dlCount]);

  const exportData = () => {
    const blob = new Blob([exportLibrary()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hi360-library.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <>
      <ScreenHeader title="Settings" onBack={goBack} />

      <Section title="Audio quality">
        <div className="group">
          <SettingRow title="On Wi-Fi" hint="Auto = lossless FLAC 16-bit">
            <select value={s.wifiQuality} onChange={(e) => settingsStore.set({ wifiQuality: e.target.value as QualityPref })}>
              {QUALITY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </SettingRow>
          <SettingRow title="On mobile data" hint="Auto = AAC 256 kbps">
            <select value={s.cellularQuality} onChange={(e) => settingsStore.set({ cellularQuality: e.target.value as QualityPref })}>
              {QUALITY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </SettingRow>
          <SettingRow title="Bit-perfect & USB DAC output" hint="Available in the Hi360 Android app" />
        </div>
        <p className="muted small">Browsers resample audio, so the web player can’t be bit-perfect. If a file can’t play, Hi360 falls back to the next best quality.</p>
      </Section>

      <Section title="Playback">
        <div className="group">
          <SettingRow title="Equalizer" hint="Seven bands" href="#/settings/equalizer">
            <span className="setting-value">{s.eqEnabled ? s.eqPreset : 'Off'}</span>
          </SettingRow>
          <SettingRow title="Preload lyrics" hint="Fetch lyrics for the current and next songs">
            <Toggle on={s.prefetchLyrics} label="Preload lyrics" onChange={(v) => settingsStore.set({ prefetchLyrics: v })} />
          </SettingRow>
        </div>
      </Section>

      <Section title="Downloads">
        <div className="group">
          <SettingRow title="Download quality" hint="Web downloads are small AAC/Ogg files">
            <select value={s.downloadQuality} onChange={(e) => settingsStore.set({ downloadQuality: e.target.value as 'aac96' | 'aac256' })}>
              <option value="aac96">{QUALITY_LABEL.aac96}</option>
              <option value="aac256">{QUALITY_LABEL.aac256}</option>
            </select>
          </SettingRow>
          <SettingRow title="Downloaded songs" href="#/downloads"><span className="setting-value">{dlCount}</span></SettingRow>
        </div>
      </Section>

      <Section title="Appearance">
        <div className="group">
          <SettingRow title="Reduce effects" hint="Turns off blur for smoother scrolling on slower devices">
            <Toggle on={s.reduceEffects} label="Reduce effects" onChange={(v) => settingsStore.set({ reduceEffects: v })} />
          </SettingRow>
        </div>
      </Section>

      <Section title="Storage">
        <div className="group">
          <SettingRow title="Used by Hi360" hint={usage || 'Calculating…'} />
          <SettingRow title="Downloads" hint={formatBytes(downloadsTotalBytes())}>
            <button type="button" className="link-btn danger" onClick={() => { void clearDownloads(); toast('Downloads removed'); }}>Remove all</button>
          </SettingRow>
          <SettingRow title="Lyrics cache">
            <button type="button" className="link-btn danger" onClick={() => { void clearLyricsCache(); toast('Lyrics cache cleared'); }}>Clear</button>
          </SettingRow>
        </div>
      </Section>

      <Section title="Your data">
        <div className="group">
          <SettingRow title="Export favorites & playlists" hint="Saves a file you can import on another device">
            <button type="button" className="link-btn" onClick={exportData}>Export</button>
          </SettingRow>
          <SettingRow title="Import from file">
            <button type="button" className="link-btn" onClick={() => fileRef.current?.click()}>Import</button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                toast(importLibrary(await f.text()) ? 'Imported' : 'That file is not a Hi360 export');
                e.target.value = '';
              }}
            />
          </SettingRow>
        </div>
      </Section>

      <Section title="Catalog">
        <div className="group">
          <SettingRow
            title={cat.index ? `${cat.index.tracks.length} songs · ${cat.index.albums.length} albums` : 'No catalog loaded'}
            hint={cat.offline ? 'Offline: using the saved copy' : cat.lastSync ? `Synced ${new Date(cat.lastSync).toLocaleTimeString()}` : 'Not synced yet'}
          >
            <button type="button" className="link-btn" disabled={cat.syncing} onClick={() => void syncCatalog(true)}>{cat.syncing ? 'Syncing…' : 'Refresh'}</button>
          </SettingRow>
          {cat.warnings > 0 && <SettingRow title={`${cat.warnings} sheet rows were skipped`} hint="Check the warnings in the catalog API response" />}
          <SettingRow title="Reset saved catalog">
            <button type="button" className="link-btn danger" onClick={() => void resetCatalogCache()}>Reset</button>
          </SettingRow>
        </div>
      </Section>

      <Section title="About">
        <div className="group">
          <SettingRow title="Hi360 web" hint={`Version ${APP_VERSION} · ${engine.kind} player`} />
        </div>
      </Section>
    </>
  );
}

export function EqualizerScreen() {
  const s = useSettings((x) => x);
  const set = (gains: number[], preset: string) => settingsStore.set({ eqGains: gains, eqPreset: preset });
  if (!engine.features.equalizer) {
    return <><ScreenHeader title="Equalizer" onBack={goBack} /><Empty title="Not available" /></>;
  }
  return (
    <>
      <ScreenHeader title="Equalizer" onBack={goBack} right={<Toggle on={s.eqEnabled} label="Equalizer" onChange={(v) => settingsStore.set({ eqEnabled: v })} />} />
      <p className="muted small">Shapes the sound inside Hi360 before it reaches your device. It needs the music host to allow browser access; if a song can’t use it, it plays unchanged.</p>
      <div className={`chips ${s.eqEnabled ? '' : 'dim'}`}>
        {Object.keys(EQ_PRESETS).map((name) => (
          <button key={name} type="button" className={`chip ${s.eqPreset === name ? 'on' : ''}`} onClick={() => set(EQ_PRESETS[name], name)}>{name}</button>
        ))}
      </div>
      <div className={`eq ${s.eqEnabled ? '' : 'dim'}`}>
        {EQ_BANDS.map((f, i) => (
          <label key={f} className="eq-row">
            <span className="eq-freq">{f >= 1000 ? `${f / 1000} kHz` : `${f} Hz`}</span>
            <input
              type="range"
              min={-12}
              max={12}
              step={1}
              value={s.eqGains[i] ?? 0}
              style={{ '--p': (((s.eqGains[i] ?? 0) + 12) / 24) * 100 + '%' } as React.CSSProperties}
              onChange={(e) => {
                const g = s.eqGains.slice();
                g[i] = parseInt(e.target.value, 10);
                set(g, 'Custom');
              }}
            />
            <span className="eq-db">{(s.eqGains[i] ?? 0) > 0 ? '+' : ''}{s.eqGains[i] ?? 0} dB</span>
          </label>
        ))}
      </div>
      <button type="button" className="btn ghost wide" onClick={() => set(EQ_PRESETS.Flat, 'Flat')}>Reset to flat</button>
    </>
  );
}

export function SettingsRouter({ route }: { route: string }) {
  return segments(route)[1] === 'equalizer' ? <EqualizerScreen /> : <SettingsScreen />;
}
