/** Shared types used across every Matiq core component. */

export type CalendarSystem = 'gregorian' | 'jalali';

/** ISO 8601 calendar date string, e.g. "2026-08-28". Always Gregorian internally,
 * regardless of which calendar system is displayed to the user. */
export type ISODate = string;

export interface DateRangeValue {
  start: ISODate | null;
  end: ISODate | null;
}

export interface DatePreset {
  /** Label shown in the presets list, e.g. "Last 7 days". */
  label: string;
  /** Returns the range this preset represents, evaluated when clicked. */
  getRange: () => DateRangeValue;
}

export interface DisabledDateConfig {
  /** Specific ISO dates to disable. */
  dates?: ISODate[];
  /** Weekday indices to disable, 0=Sunday..6=Saturday (JS convention). */
  weekdays?: number[];
  /** Disable every date before this ISO date (exclusive of min itself unless equal). */
  min?: ISODate;
  /** Disable every date after this ISO date. */
  max?: ISODate;
  /** Escape hatch for arbitrary rules. */
  predicate?: (iso: ISODate) => boolean;
}

export interface ChartDatum {
  label: string;
  value: number;
  /** Optional explicit color override (CSS color string). */
  color?: string;
}

export interface ImageItem {
  src: string;
  alt?: string;
  caption?: string;
  /** Optional low-res placeholder shown while the full image loads. */
  thumbnail?: string;
}

export type PlaybackState =
  | 'idle'
  | 'loading'
  | 'buffering'
  | 'playing'
  | 'paused'
  | 'seeking'
  | 'ended'
  | 'error';

/** Supplies a preview image URL (or a promise of one) for a given point in the
 * video, used by the progress-bar scrub tooltip. Returning `null`/`undefined`
 * falls back to a plain timestamp tooltip. This is a deliberately small,
 * dependency-free extension point — the core does not extract thumbnails
 * from video frames itself. */
export type ThumbnailPreviewFn = (
  timeSeconds: number,
) => string | null | undefined | Promise<string | null | undefined>;

export interface MatiqChangeEventDetail<T = unknown> {
  value: T;
}
