import { fadeIn, fadeOut } from '../animation.js';
import { getMessages, format } from '../i18n.js';
import type { PlaybackState, ThumbnailPreviewFn } from '../types.js';

const STYLE = `
  :host {
    --mn-accent: var(--matiq-accent, #C2762B);
    --mn-ink: #F4F1EA;
    --mn-dur: var(--matiq-duration-base, 180ms);
    display: block; position: relative; background: #000; border-radius: var(--matiq-radius-lg, 12px);
    overflow: hidden; font-family: var(--matiq-font, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif); aspect-ratio: 16 / 9;
    direction: ltr;
  }
  .stage { position: relative; width: 100%; height: 100%; }
  video { width: 100%; height: 100%; display: block; object-fit: contain; background: #000; }

  .center-btn {
    position: absolute; inset: 0; margin: auto; width: 64px; height: 64px; border-radius: 50%;
    background: rgba(0,0,0,.55); border: 1.5px solid rgba(255,255,255,.5); color: #fff;
    display: flex; align-items: center; justify-content: center; cursor: pointer;
    opacity: 0; transition: opacity var(--mn-dur) ease; pointer-events: none;
  }
  :host([data-state="paused"]) .center-btn, :host([data-state="ended"]) .center-btn { opacity: 1; pointer-events: auto; }
  :host([data-state="error"]) .center-btn { display: none; }

  .spinner {
    position: absolute; inset: 0; margin: auto; width: 40px; height: 40px; border-radius: 50%;
    border: 3px solid rgba(255,255,255,.25); border-top-color: #fff; opacity: 0;
    animation: mn-spin 0.9s linear infinite;
  }
  :host([data-state="buffering"]) .spinner, :host([data-state="loading"]) .spinner { opacity: 1; }
  @keyframes mn-spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .spinner { animation-duration: 1.8s; } }

  .error-box {
    position: absolute; inset: 0; display: none; flex-direction: column; align-items: center; justify-content: center;
    gap: 8px; color: #fff; background: rgba(0,0,0,.55); text-align: center; padding: 20px;
  }
  :host([data-state="error"]) .error-box { display: flex; }
  .error-box .msg { font-size: 13px; opacity: .85; max-width: 32ch; }

  .controls {
    position: absolute; left: 0; right: 0; bottom: 0; padding: 10px 12px 10px;
    background: linear-gradient(to top, rgba(0,0,0,.75), rgba(0,0,0,0));
    display: flex; flex-direction: column; gap: 6px; min-width: 0;
    opacity: 1; transition: opacity var(--mn-dur) ease; color: var(--mn-ink);
  }
  :host(.hide-controls) .controls { opacity: 0; pointer-events: none; }
  :host([data-state="paused"]) .controls, :host([data-state="ended"]) .controls { opacity: 1; pointer-events: auto; }
  .bar-row { display: flex; align-items: center; gap: 4px; min-width: 0; }
  .progress { position: relative; height: 14px; display: flex; align-items: center; cursor: pointer; flex: 1; }
  .progress .track { position: relative; height: 4px; width: 100%; background: rgba(255,255,255,.25); border-radius: 3px; overflow: hidden; }
  .progress .buffered { position: absolute; inset: 0; width: 0%; background: rgba(255,255,255,.35); }
  .progress .played { position: absolute; inset: 0; width: 0%; background: var(--mn-accent); }
  .progress .thumb { position: absolute; top: 50%; width: 11px; height: 11px; border-radius: 50%; background: var(--mn-accent); transform: translate(-50%, -50%); left: 0%; }
  .preview {
    position: absolute; bottom: 22px; transform: translateX(-50%); display: none; flex-direction: column; align-items: center; gap: 4px;
  }
  .progress:hover .preview, .progress:focus-within .preview { display: flex; }
  .preview img { width: 120px; height: 68px; object-fit: cover; border-radius: 6px; border: 1px solid rgba(255,255,255,.3); background: #111; }
  .preview .t { background: rgba(0,0,0,.85); color: #fff; font-size: 11px; padding: 2px 6px; border-radius: 4px; font-variant-numeric: tabular-nums; }

  /* The control bar has to survive a narrow player. Without wrapping and
     shrinkable children the row keeps its intrinsic width and overflows the
     host, which scrolls the whole page sideways on a phone. */
  .row2 { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; row-gap: 6px; min-width: 0; }
  button.ctl { background: transparent; border: 0; color: var(--mn-ink); cursor: pointer; padding: 4px; display: flex; align-items: center; justify-content: center; border-radius: 6px; }
  button.ctl:hover { color: var(--mn-accent); }
  button.ctl:focus-visible, .progress:focus-visible { outline: 2px solid var(--mn-accent); outline-offset: 2px; }
  .time { font-size: 12px; font-variant-numeric: tabular-nums; color: var(--mn-ink); opacity: .9; white-space: nowrap; }
  .spacer { flex: 1 1 0; min-width: 0; }
  .vol-slider { flex: 0 1 60px; width: 60px; min-width: 36px; accent-color: var(--mn-accent); }
  select.speed { background: rgba(255,255,255,.08); color: var(--mn-ink); border: 1px solid rgba(255,255,255,.25); border-radius: 6px; font-size: 12px; padding: 2px 4px; }
  .cc-btn.active, .pip-btn.active { color: var(--mn-accent); }
  .gesture-flash {
    position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); background: rgba(0,0,0,.6);
    color: #fff; padding: 10px 16px; border-radius: 10px; font-size: 13px; opacity: 0; pointer-events: none;
  }
`;

const TEMPLATE = document.createElement('template');
TEMPLATE.innerHTML = `
<style>${STYLE}</style>
<div class="stage">
  <video part="video"></video>
  <div class="spinner"></div>
  <div class="gesture-flash"></div>
  <div class="error-box">
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 8v5M12 16h.01"/></svg>
    <span class="msg"></span>
  </div>
  <button class="center-btn" type="button">
    <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
  </button>
  <div class="controls">
    <div class="bar-row">
      <div class="progress" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
        <div class="preview"><img alt="" /><span class="t">00:00</span></div>
        <div class="track"><span class="buffered"></span><span class="played"></span></div>
        <span class="thumb"></span>
      </div>
    </div>
    <div class="row2">
      <button class="ctl play" type="button">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
      </button>
      <button class="ctl mute" type="button">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M3 10v4h4l5 5V5L7 10H3z"/></svg>
      </button>
      <input class="vol-slider" type="range" min="0" max="1" step="0.05" value="1" />
      <span class="time"><span class="cur">00:00</span> / <span class="dur">00:00</span></span>
      <span class="spacer"></span>
      <button class="ctl cc-btn" type="button" hidden>CC</button>
      <select class="speed">
        <option value="0.5">0.5x</option>
        <option value="1" selected>1x</option>
        <option value="1.25">1.25x</option>
        <option value="1.5">1.5x</option>
        <option value="2">2x</option>
      </select>
      <button class="ctl pip-btn" type="button" hidden>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><rect x="12" y="12" width="7" height="6" rx="1" fill="currentColor" stroke="none"/></svg>
      </button>
      <button class="ctl fs" type="button">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>
      </button>
    </div>
  </div>
</div>
`;

function fmt(t: number): string {
  if (!isFinite(t)) return '00:00';
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60);
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export class MatiqVideoPlayer extends HTMLElement {
  static get observedAttributes() { return ['src', 'poster', 'captions', 'captions-lang']; }

  private root: ShadowRoot;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;
  private state: PlaybackState = 'idle';
  private thumbFn: ThumbnailPreviewFn | null = null;
  private thumbToken = 0;
  private touchStartY: number | null = null;
  private lastTapTime = 0;

  private video!: HTMLVideoElement;
  private progress!: HTMLElement;
  private played!: HTMLElement;
  private buffered!: HTMLElement;
  private thumbEl!: HTMLElement;
  private previewImg!: HTMLImageElement;
  private previewTime!: HTMLElement;
  private curEl!: HTMLElement;
  private durEl!: HTMLElement;
  private playBtn!: HTMLButtonElement;
  private centerBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private volSlider!: HTMLInputElement;
  private ccBtn!: HTMLButtonElement;
  private pipBtn!: HTMLButtonElement;
  private speedSel!: HTMLSelectElement;
  private fsBtn!: HTMLButtonElement;
  private gestureFlash!: HTMLElement;

  constructor() {
    super();
    this.root = this.attachShadow({ mode: 'open' });
    this.root.appendChild(TEMPLATE.content.cloneNode(true));
  }

  connectedCallback(): void {
    this.tabIndex = this.tabIndex >= 0 ? this.tabIndex : 0;
    this.video = this.root.querySelector('video')!;
    this.progress = this.root.querySelector('.progress')!;
    this.played = this.root.querySelector('.played')!;
    this.buffered = this.root.querySelector('.buffered')!;
    this.thumbEl = this.root.querySelector('.thumb')!;
    this.previewImg = this.root.querySelector('.preview img')!;
    this.previewTime = this.root.querySelector('.preview .t')!;
    this.curEl = this.root.querySelector('.cur')!;
    this.durEl = this.root.querySelector('.dur')!;
    this.playBtn = this.root.querySelector('.play')!;
    this.centerBtn = this.root.querySelector('.center-btn')!;
    this.muteBtn = this.root.querySelector('.mute')!;
    this.volSlider = this.root.querySelector('.vol-slider')!;
    this.ccBtn = this.root.querySelector('.cc-btn')!;
    this.pipBtn = this.root.querySelector('.pip-btn')!;
    this.speedSel = this.root.querySelector('.speed')!;
    this.fsBtn = this.root.querySelector('.fs')!;
    this.gestureFlash = this.root.querySelector('.gesture-flash')!;

    const t = getMessages().videoPlayer;
    this.root.querySelector('.error-box .msg')!.textContent = t.playbackError;
    this.centerBtn.setAttribute('aria-label', t.play);
    this.progress.setAttribute('aria-label', t.progressSlider);
    this.playBtn.setAttribute('aria-label', t.playPause);
    this.muteBtn.setAttribute('aria-label', t.mute);
    this.volSlider.setAttribute('aria-label', t.volume);
    this.ccBtn.setAttribute('aria-label', t.captions);
    this.speedSel.setAttribute('aria-label', t.playbackSpeed);
    this.pipBtn.setAttribute('aria-label', t.pictureInPicture);
    this.fsBtn.setAttribute('aria-label', t.fullscreen);

    if (this.hasAttribute('src')) this.video.src = this.getAttribute('src')!;
    if (this.hasAttribute('poster')) this.video.poster = this.getAttribute('poster')!;
    if (this.hasAttribute('captions')) this.addTrack();
    this.video.preload = 'metadata';

    // Picture-in-Picture is not universally supported (notably not on iOS Safari's <video> the same way) — feature-detect and hide the affordance rather than showing a button that fails.
    if ('pictureInPictureEnabled' in document) this.pipBtn.hidden = false;

    this.setState('idle');

    this.video.addEventListener('loadstart', () => this.setState('loading'));
    this.video.addEventListener('loadedmetadata', () => { this.durEl.textContent = fmt(this.video.duration); });
    this.video.addEventListener('timeupdate', () => this.updateProgress());
    this.video.addEventListener('progress', () => this.updateBuffered());
    this.video.addEventListener('waiting', () => this.setState('buffering'));
    this.video.addEventListener('seeking', () => this.setState('seeking'));
    this.video.addEventListener('seeked', () => this.setState(this.video.paused ? 'paused' : 'playing'));
    this.video.addEventListener('playing', () => this.setState('playing'));
    this.video.addEventListener('play', () => { this.setPlayIcon(true); if (this.state !== 'buffering' && this.state !== 'seeking') this.setState('playing'); });
    this.video.addEventListener('pause', () => { this.setPlayIcon(false); if (this.state !== 'ended') this.setState('paused'); });
    this.video.addEventListener('ended', () => this.setState('ended'));
    this.video.addEventListener('error', () => this.setState('error'));

    this.playBtn.addEventListener('click', () => this.toggle());
    this.centerBtn.addEventListener('click', () => this.toggle());
    this.muteBtn.addEventListener('click', () => { this.video.muted = !this.video.muted; this.updateVolIcon(); });
    this.volSlider.addEventListener('input', (e) => {
      this.video.volume = Number((e.target as HTMLInputElement).value);
      this.video.muted = this.video.volume === 0;
      this.updateVolIcon();
    });
    this.speedSel.addEventListener('change', (e) => { this.video.playbackRate = Number((e.target as HTMLSelectElement).value); });
    this.ccBtn.addEventListener('click', () => this.toggleCaptions());
    this.pipBtn.addEventListener('click', () => this.togglePip());
    this.fsBtn.addEventListener('click', () => this.toggleFullscreen());

    this.progress.addEventListener('click', (e) => this.seekFromEvent(e as MouseEvent));
    this.progress.addEventListener('mousemove', (e) => this.hoverPreview(e as MouseEvent));
    this.progress.addEventListener('keydown', (e) => this.onProgressKeydown(e as KeyboardEvent));

    this.addEventListener('mousemove', () => this.wakeControls());
    this.addEventListener('keydown', (e) => this.onHostKeydown(e as KeyboardEvent));

    this.addEventListener('touchstart', (e) => this.onTouchStart(e as TouchEvent), { passive: true });
    this.addEventListener('touchmove', (e) => this.onTouchMove(e as TouchEvent), { passive: false });
    this.addEventListener('touchend', () => { this.touchStartY = null; });
  }

  attributeChangedCallback(name: string, oldV: string | null, newV: string | null): void {
    if (!this.video || oldV === newV) return;
    if (name === 'src') this.video.src = newV ?? '';
    if (name === 'poster') this.video.poster = newV ?? '';
    if (name === 'captions') this.addTrack();
  }

  /** Configurable, dependency-free scrub-preview extension point. Return a
   * thumbnail image URL (or a Promise of one) for a given time; return
   * null/undefined to fall back to a plain timestamp tooltip. */
  get getPreviewThumbnail(): ThumbnailPreviewFn | null { return this.thumbFn; }
  set getPreviewThumbnail(fn: ThumbnailPreviewFn | null) { this.thumbFn = fn; }

  get playbackState(): PlaybackState { return this.state; }

  private addTrack(): void {
    [...this.video.querySelectorAll('track')].forEach((t) => t.remove());
    const track = document.createElement('track');
    track.kind = 'subtitles';
    track.src = this.getAttribute('captions')!;
    track.srclang = this.getAttribute('captions-lang') || 'en';
    track.default = false;
    this.video.appendChild(track);
    this.ccBtn.hidden = false;
  }

  toggle(): void {
    if (this.video.paused) this.video.play().catch(() => this.setState('error'));
    else this.video.pause();
  }

  private setState(state: PlaybackState): void {
    this.state = state;
    this.setAttribute('data-state', state);
  }

  private setPlayIcon(isPlaying: boolean): void {
    const icon = isPlaying
      ? '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>'
      : '<path d="M8 5v14l11-7z"/>';
    this.playBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">${icon}</svg>`;
  }

  private updateProgress(): void {
    const { currentTime, duration } = this.video;
    const pct = duration ? (currentTime / duration) * 100 : 0;
    this.played.style.width = pct + '%';
    this.thumbEl.style.left = pct + '%';
    this.curEl.textContent = fmt(currentTime);
    this.progress.setAttribute('aria-valuenow', String(Math.round(pct)));
  }

  private updateBuffered(): void {
    const { buffered, duration } = this.video;
    if (!buffered.length || !duration) return;
    const end = buffered.end(buffered.length - 1);
    this.buffered.style.width = ((end / duration) * 100) + '%';
  }

  private updateVolIcon(): void {
    const muted = this.video.muted || this.video.volume === 0;
    const icon = muted
      ? '<path d="M16.5 12L20 8.5 18.5 7 15 10.5 11.5 7 10 8.5 13.5 12 10 15.5 11.5 17 15 13.5 18.5 17 20 15.5z"/>'
      : '<path d="M3 10v4h4l5 5V5L7 10H3z"/>';
    this.muteBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">${icon}</svg>`;
  }

  private seekFromEvent(e: MouseEvent): void {
    const rect = this.progress.getBoundingClientRect();
    const pct = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    if (this.video.duration) this.video.currentTime = pct * this.video.duration;
  }

  private hoverPreview(e: MouseEvent): void {
    const rect = this.progress.getBoundingClientRect();
    const pct = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const t = pct * (this.video.duration || 0);
    this.previewTime.textContent = fmt(t);

    if (this.thumbFn) {
      const token = ++this.thumbToken;
      Promise.resolve(this.thumbFn(t)).then((url) => {
        if (token !== this.thumbToken) return; // stale
        if (url) { this.previewImg.src = url; this.previewImg.style.display = 'block'; }
        else this.previewImg.style.display = 'none';
      });
    } else {
      this.previewImg.style.display = 'none';
    }
  }

  private onProgressKeydown(e: KeyboardEvent): void {
    const step = 5;
    if (e.key === 'ArrowRight') { e.preventDefault(); this.video.currentTime = Math.min(this.video.duration, this.video.currentTime + step); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); this.video.currentTime = Math.max(0, this.video.currentTime - step); }
  }

  private toggleCaptions(): void {
    const track = this.video.textTracks[0];
    if (!track) return;
    const on = track.mode === 'showing';
    track.mode = on ? 'hidden' : 'showing';
    this.ccBtn.classList.toggle('active', !on);
  }

  private togglePip(): void {
    if (document.pictureInPictureElement) {
      document.exitPictureInPicture().catch(() => {});
    } else if (this.video.requestPictureInPicture) {
      this.video.requestPictureInPicture().catch(() => {});
    }
  }

  private toggleFullscreen(): void {
    if (document.fullscreenElement) document.exitFullscreen();
    else this.requestFullscreen();
  }

  private wakeControls(): void {
    this.classList.remove('hide-controls');
    if (this.hideTimer) clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => {
      if (!this.video.paused) this.classList.add('hide-controls');
    }, 2600);
  }

  private flash(text: string): void {
    this.gestureFlash.textContent = text;
    fadeIn(this.gestureFlash, { duration: 100 });
    window.setTimeout(() => fadeOut(this.gestureFlash, { duration: 250 }), 500);
  }

  // ---------- touch gestures (enhancements, never the only way to act) ----------

  private onTouchStart(e: TouchEvent): void {
    const touch = e.touches[0];
    if (!touch) return;
    this.touchStartY = touch.clientY;

    const now = Date.now();
    if (now - this.lastTapTime < 300) {
      const rect = this.getBoundingClientRect();
      const x = touch.clientX - rect.left;
      if (x < rect.width / 2) {
        this.video.currentTime = Math.max(0, this.video.currentTime - 10);
        this.flash(getMessages().videoPlayer.seekBackward);
      } else {
        this.video.currentTime = Math.min(this.video.duration, this.video.currentTime + 10);
        this.flash(getMessages().videoPlayer.seekForward);
      }
    }
    this.lastTapTime = now;
  }

  private onTouchMove(e: TouchEvent): void {
    if (this.touchStartY === null) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dy = this.touchStartY - touch.clientY;
    if (Math.abs(dy) < 12) return;
    e.preventDefault();
    const delta = dy / 300;
    this.video.volume = Math.min(1, Math.max(0, this.video.volume + delta));
    this.video.muted = false;
    this.volSlider.value = String(this.video.volume);
    this.updateVolIcon();
    this.flash(format(getMessages().videoPlayer.volumeChanged, { percent: Math.round(this.video.volume * 100) }));
    this.touchStartY = touch.clientY;
  }

  private onHostKeydown(e: KeyboardEvent): void {
    switch (e.key) {
      case ' ': case 'k': case 'K': e.preventDefault(); this.toggle(); break;
      case 'ArrowRight': this.video.currentTime = Math.min(this.video.duration, this.video.currentTime + 5); break;
      case 'ArrowLeft': this.video.currentTime = Math.max(0, this.video.currentTime - 5); break;
      case 'ArrowUp': e.preventDefault(); this.video.volume = Math.min(1, this.video.volume + 0.05); this.volSlider.value = String(this.video.volume); this.updateVolIcon(); break;
      case 'ArrowDown': e.preventDefault(); this.video.volume = Math.max(0, this.video.volume - 0.05); this.volSlider.value = String(this.video.volume); this.updateVolIcon(); break;
      case 'm': case 'M': this.video.muted = !this.video.muted; this.updateVolIcon(); break;
      case 'f': case 'F': this.toggleFullscreen(); break;
      case 'c': case 'C': this.toggleCaptions(); break;
      default: break;
    }
  }
}

if (!customElements.get('matiq-video-player')) {
  customElements.define('matiq-video-player', MatiqVideoPlayer);
}
