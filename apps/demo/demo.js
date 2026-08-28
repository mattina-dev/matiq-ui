import '../../packages/core/dist/index.js';

// ---------- theme toggle (explicit override of prefers-color-scheme) ----------
// Demonstrates the library's light/dark story end-to-end: @matiq/core's
// own tokens.css and this page's tokens both key off the same
// `data-matiq-theme` attribute on <html>, following the same
// system → explicit-override pattern (see packages/core/src/tokens.css).
const root = document.documentElement;
const themeBtn = document.getElementById('theme-toggle');
function systemPrefersDark() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}
function applyTheme(mode) {
  if (mode === 'system') root.removeAttribute('data-matiq-theme');
  else root.setAttribute('data-matiq-theme', mode);
  const effective = mode === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : mode;
  themeBtn.textContent = effective === 'dark' ? '☀️ Light mode' : '🌙 Dark mode';
}
let storedTheme = 'system';
try { storedTheme = localStorage.getItem('matiq-demo-theme') || 'system'; } catch { /* private mode, etc. */ }
applyTheme(storedTheme);
themeBtn.addEventListener('click', () => {
  const current = root.getAttribute('data-matiq-theme') || (systemPrefersDark() ? 'dark' : 'light');
  const next = current === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try { localStorage.setItem('matiq-demo-theme', next); } catch { /* ignore */ }
});

// ---------- code tabs ----------
document.querySelectorAll('.code-tabs').forEach((group) => {
  group.querySelectorAll('.tab-buttons button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      group.querySelectorAll('.tab-buttons button').forEach((b) => b.classList.toggle('active', b === btn));
      group.querySelectorAll('.snippet').forEach((pre) => pre.classList.toggle('active', pre.dataset.tab === tab));
    });
  });
});

// ---------- date picker (single) ----------
const dp = document.getElementById('dp');
dp.disabledDates = { weekdays: [5] }; // Friday
dp.addEventListener('change', (e) => {
  console.log('[matiq-date-picker] change ->', e.detail);
});

// ---------- date picker (range) ----------
const dpRange = document.getElementById('dpRange');
dpRange.addEventListener('change', (e) => {
  console.log('[matiq-date-picker range] change ->', e.detail);
});

// ---------- video player ----------
const video = document.getElementById('video');
const videoStateLabel = document.getElementById('video-state');
new MutationObserver(() => {
  videoStateLabel.textContent = video.getAttribute('data-state') || 'idle';
}).observe(video, { attributes: true, attributeFilter: ['data-state'] });

// Demonstrates the configurable thumbnail-preview extension point — here we
// synthesize a placeholder image per 10-second bucket instead of extracting
// a real video frame (see README: "Video thumbnails" for why).
video.getPreviewThumbnail = (t) => {
  const bucket = Math.floor(t / 10);
  const hue = (bucket * 47) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="hsl(${hue} 40% 30%)"/><text x="8" y="80" fill="white" font-size="14" font-family="monospace">${Math.floor(t)}s</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

// ---------- image viewer ----------
const gallery = document.getElementById('gallery');
gallery.images = [
  { src: 'https://picsum.photos/seed/matiq-1/900/700', alt: 'First scene', caption: 'An afternoon café — sample photo 1' },
  { src: 'https://picsum.photos/seed/matiq-2/900/700', alt: 'Second scene', caption: 'Natural light through a window — sample photo 2' },
  { src: 'https://picsum.photos/seed/matiq-3/900/700', alt: 'Third scene', caption: 'A minimal desk setup — sample photo 3' },
  { src: 'https://picsum.photos/seed/matiq-4/900/700', alt: 'Fourth scene', caption: 'Architectural detail — sample photo 4' },
];

// ---------- bar chart ----------
const bar = document.getElementById('bar');
bar.data = [
  { label: 'Sat', value: 82 },
  { label: 'Sun', value: 95 },
  { label: 'Mon', value: 61 },
  { label: 'Tue', value: 74 },
  { label: 'Wed', value: 88 },
  { label: 'Thu', value: 132 },
  { label: 'Fri', value: 149 },
];

document.querySelectorAll('[data-sort]').forEach((btn) => {
  btn.addEventListener('click', () => bar.setAttribute('sort', btn.dataset.sort));
});

// ---------- pie chart ----------
const pie = document.getElementById('pie');
const browserShare = [
  { label: 'Chrome', value: 64 },
  { label: 'Safari', value: 18 },
  { label: 'Firefox', value: 6 },
  { label: 'Edge', value: 5 },
  { label: 'Samsung Internet', value: 3 },
  { label: 'Opera', value: 2 },
  { label: 'Other browsers', value: 2 },
];
pie.data = browserShare;

document.getElementById('toggle-donut').addEventListener('click', () => {
  pie.toggleAttribute('donut');
});

document.getElementById('add-slices').addEventListener('click', () => {
  const many = Array.from({ length: 14 }, (_, i) => ({ label: `Category ${i + 1}`, value: Math.round(Math.random() * 100) }));
  pie.data = many; // triggers the >max-slices warning + "Other" merge
});
