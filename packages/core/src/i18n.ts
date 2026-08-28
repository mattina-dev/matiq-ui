/**
 * Global, single-point text and locale configuration for every Matiq
 * component. All user-facing strings (button labels, `aria-label`s, chart
 * captions, calendar month/weekday names, ...) live here as English
 * defaults; nothing is hardcoded to a specific language anywhere else in
 * `@matiq/core`. To localize the whole library — for every component, on
 * every page that loads it — call `configureMatiq()` once with only the
 * keys you want to change.
 *
 * ```ts
 * import { configureMatiq } from '@matiq/core';
 *
 * configureMatiq({
 *   locale: 'fr-FR',
 *   datePicker: { today: "Aujourd'hui", previousMonth: 'Mois précédent' },
 * });
 * ```
 *
 * A deep partial merge means you only ever specify what you're overriding;
 * everything else keeps its English default. Every component reads from
 * `getMessages()` at render time, so a call to `configureMatiq()` takes
 * effect immediately for components already on the page as well as ones
 * created afterward.
 */

export interface Messages {
  /** BCP-47 locale tag used for `Intl.NumberFormat` in both charts (bar
   * chart value labels, pie chart legend/tooltip/table percentages). */
  locale: string;

  datePicker: {
    openCalendar: string;
    selectDate: string;
    selectDateRange: string;
    presetsGroupLabel: string;
    selectRangeStart: string;
    selectRangeEnd: string;
    today: string;
    /** Appended to a day's `aria-label` when it is today's date, e.g. ", Today". */
    todaySuffix: string;
    switchToGregorian: string;
    switchToJalali: string;
    previousMonth: string;
    nextMonth: string;
    gregorianPlaceholder: string;
    jalaliPlaceholder: string;
    /** Farvardin..Esfand, in order. Defaults to the standard English
     * transliteration; pass the Persian script names here to localize. */
    jalaliMonths: readonly string[];
    /** Saturday..Friday short labels (the Jalali week starts on Saturday). */
    jalaliWeekdaysShort: readonly string[];
    presets: {
      today: string;
      yesterday: string;
      last7Days: string;
      last30Days: string;
      thisMonth: string;
    };
  };

  videoPlayer: {
    playbackError: string;
    play: string;
    progressSlider: string;
    playPause: string;
    mute: string;
    volume: string;
    captions: string;
    playbackSpeed: string;
    pictureInPicture: string;
    fullscreen: string;
    /** Touch-gesture flash shown on a double-tap-back seek, e.g. "‹‹ 10s". */
    seekBackward: string;
    /** Touch-gesture flash shown on a double-tap-forward seek, e.g. "10s ››". */
    seekForward: string;
    /** Touch-gesture flash shown while dragging to change volume. `{percent}` is replaced with the new volume, e.g. "Volume {percent}%". */
    volumeChanged: string;
  };

  imageViewer: {
    zoomImage: string;
    previousImage: string;
    nextImage: string;
    thumbnails: string;
    fullscreenView: string;
    close: string;
    /** `{index}` / `{total}` are replaced. Used for each thumbnail's `aria-label`. */
    thumbnailLabel: string;
    /** `{index}` / `{total}` are replaced. Announced via `aria-live` on navigation; `{caption}` is appended separately when present. */
    imageAnnouncement: string;
  };

  barChart: {
    showDataTable: string;
    hideDataTable: string;
    /** Canvas `aria-label` fallback used only when no `title` attribute is set. */
    defaultAriaLabel: string;
    /** Data-table `<caption>` fallback used only when no `title` attribute is set. */
    defaultCaption: string;
  };

  pieChart: {
    /** Center KPI label in donut mode, e.g. "Total". */
    total: string;
    showDataTable: string;
    hideDataTable: string;
    defaultAriaLabel: string;
    defaultCaption: string;
    valueColumn: string;
    percentColumn: string;
    /** Label used for the merged slice when slices exceed `max-slices`. */
    otherLabel: string;
    /** Shown when slice count exceeds `max-slices` by a wide margin.
     * `{count}` = total categories in the input data, `{shown}` = how many
     * are shown as individual slices before merging into `otherLabel`. */
    tooManySlicesWarning: string;
  };
}

export const defaultMessages: Messages = {
  locale: 'en-US',

  datePicker: {
    openCalendar: 'Open calendar',
    selectDate: 'Select date',
    selectDateRange: 'Select date range',
    presetsGroupLabel: 'Presets',
    selectRangeStart: 'Select the start date',
    selectRangeEnd: 'Now select the end date',
    today: 'Today',
    todaySuffix: ', Today',
    switchToGregorian: 'Gregorian',
    switchToJalali: 'Jalali',
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    gregorianPlaceholder: 'yyyy-mm-dd',
    jalaliPlaceholder: 'yyyy/mm/dd',
    jalaliMonths: [
      'Farvardin', 'Ordibehesht', 'Khordad', 'Tir', 'Mordad', 'Shahrivar',
      'Mehr', 'Aban', 'Azar', 'Dey', 'Bahman', 'Esfand',
    ],
    jalaliWeekdaysShort: ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    presets: {
      today: 'Today',
      yesterday: 'Yesterday',
      last7Days: 'Last 7 days',
      last30Days: 'Last 30 days',
      thisMonth: 'This month',
    },
  },

  videoPlayer: {
    playbackError: 'Playback failed.',
    play: 'Play',
    progressSlider: 'Playback position',
    playPause: 'Play/Pause',
    mute: 'Mute',
    volume: 'Volume',
    captions: 'Captions',
    playbackSpeed: 'Playback speed',
    pictureInPicture: 'Picture-in-picture',
    fullscreen: 'Fullscreen',
    seekBackward: '‹‹ 10s',
    seekForward: '10s ››',
    volumeChanged: 'Volume {percent}%',
  },

  imageViewer: {
    zoomImage: 'Zoom image',
    previousImage: 'Previous image',
    nextImage: 'Next image',
    thumbnails: 'Thumbnails',
    fullscreenView: 'Fullscreen image view',
    close: 'Close',
    thumbnailLabel: 'Image {index} of {total}',
    imageAnnouncement: 'Image {index} of {total}',
  },

  barChart: {
    showDataTable: 'Show data table',
    hideDataTable: 'Hide data table',
    defaultAriaLabel: 'Bar chart',
    defaultCaption: 'Bar chart data',
  },

  pieChart: {
    total: 'Total',
    showDataTable: 'Show data table',
    hideDataTable: 'Hide data table',
    defaultAriaLabel: 'Pie chart',
    defaultCaption: 'Pie chart data',
    valueColumn: 'Value',
    percentColumn: 'Percent',
    otherLabel: 'Other',
    tooManySlicesWarning:
      '{count} categories is too many for a pie chart — showing the top {shown} and merging the rest into "Other". A bar chart reads better at this size.',
  },
};

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function deepMerge<T>(base: T, patch: unknown): T {
  if (!isPlainObject(patch)) return base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const key of Object.keys(patch)) {
    const patchVal = (patch as Record<string, unknown>)[key];
    const baseVal = out[key];
    out[key] = isPlainObject(baseVal) && isPlainObject(patchVal) ? deepMerge(baseVal, patchVal) : patchVal;
  }
  return out as T;
}

/** Recursive partial — every nested object's keys are optional too, so a
 * `configureMatiq()` call only needs to name what it's overriding. */
export type DeepPartial<T> = T extends object
  ? { [K in keyof T]?: T[K] extends readonly unknown[] ? T[K] : DeepPartial<T[K]> }
  : T;

let current: Messages = defaultMessages;

/** The single global configuration point for every Matiq component's text
 * and number locale. Call once (e.g. at app startup); every `<matiq-*>`
 * element already on the page or created afterward picks it up. */
export function configureMatiq(overrides: DeepPartial<Messages>): void {
  current = deepMerge(current, overrides);
}

/** Current effective messages — English defaults merged with whatever was
 * passed to `configureMatiq()`. Components call this at render time rather
 * than caching a snapshot, so a `configureMatiq()` call always applies
 * immediately. */
export function getMessages(): Messages {
  return current;
}

/** Fills `{token}` placeholders in a message template, e.g.
 * `format('Image {index} of {total}', { index: 2, total: 5 })`. */
export function format(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? `{${key}}`));
}
