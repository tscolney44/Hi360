type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => void };
type Orientation = { lock?: (o: string) => Promise<void>; unlock?: () => void };

const orientation = (): Orientation | undefined => (screen as unknown as { orientation?: Orientation }).orientation;

export const fullscreenElement = (): Element | null => document.fullscreenElement ?? (document as FsDoc).webkitFullscreenElement ?? null;

/** A real desktop / laptop (mouse + hover), as opposed to a phone or tablet. */
export const isDesktop = (): boolean => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/**
 * Full screen for the video. Phones and tablets follow the device orientation (rotate the phone to
 * switch between portrait and landscape); on a real desktop the screen is locked to landscape.
 */
export async function enterFullscreen(el: HTMLElement, video?: HTMLVideoElement) {
  try {
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
    else if ((el as FsEl).webkitRequestFullscreen) (el as FsEl).webkitRequestFullscreen!();
    else if (video && (video as unknown as { webkitEnterFullscreen?: () => void }).webkitEnterFullscreen) {
      (video as unknown as { webkitEnterFullscreen: () => void }).webkitEnterFullscreen(); // iPhone: native player
      return;
    }
    if (isDesktop()) await orientation()?.lock?.('landscape');
  } catch {
    /* fullscreen or orientation lock refused: nothing to do */
  }
}

export async function exitFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if ((document as FsDoc).webkitFullscreenElement) (document as FsDoc).webkitExitFullscreen?.();
  } catch {
    /* ignore */
  }
  try {
    orientation()?.unlock?.();
  } catch {
    /* ignore */
  }
}

export function toggleVideoFullscreen() {
  const stage = document.querySelector<HTMLElement>('.video-stage');
  if (!stage) return;
  if (fullscreenElement()) void exitFullscreen();
  else void enterFullscreen(stage, stage.querySelector('video') ?? undefined);
}
