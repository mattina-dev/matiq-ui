export { MatiqDatePicker } from './components/date-picker.js';
export { MatiqVideoPlayer } from './components/video-player.js';
export { MatiqImageViewer } from './components/image-viewer.js';
export { MatiqBarChart } from './components/bar-chart.js';
export { MatiqPieChart } from './components/pie-chart.js';

export * as jalali from './utils/jalali.js';
export * as dateMath from './utils/date-math.js';
export { isDateDisabled, defaultPresets } from './utils/disabled-dates.js';

export * from './types.js';
export { DURATION, EASING, prefersReducedMotion, animate, fadeIn, fadeOut, scaleFadeIn, scaleFadeOut, slideIn, whenDone } from './animation.js';
export { trapFocus, rememberFocus, announce } from './a11y.js';
export type { FocusTrap } from './a11y.js';
export { configureMatiq, getMessages, defaultMessages, format } from './i18n.js';
export type { Messages, DeepPartial } from './i18n.js';

declare global {
  interface HTMLElementTagNameMap {
    'matiq-date-picker': import('./components/date-picker.js').MatiqDatePicker;
    'matiq-video-player': import('./components/video-player.js').MatiqVideoPlayer;
    'matiq-image-viewer': import('./components/image-viewer.js').MatiqImageViewer;
    'matiq-bar-chart': import('./components/bar-chart.js').MatiqBarChart;
    'matiq-pie-chart': import('./components/pie-chart.js').MatiqPieChart;
  }
}
