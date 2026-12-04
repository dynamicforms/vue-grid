import { isNumber, isPlainObject } from 'lodash-es';

import { CellOptions, CellOptionsInternal } from './interfaces';
import { columnIdOption } from './internal-exports';
import { escapeHtml } from './safe-content';

export interface LocaleWithOptions {
  locale?: string;
  localeOptions?: Intl.NumberFormatOptions;
}

type RLocaleWithOptions = Required<LocaleWithOptions>;

const defaultLocaleOptions: Intl.NumberFormatOptions = { useGrouping: false };

function isLocaleWithOptions(obj: any): obj is LocaleWithOptions {
  return isPlainObject(obj) && 'locale' in obj;
}

class Measurement {
  protected formatter: Intl.NumberFormat;

  public maxWhole: number = 0;

  public maxDecimals: number = 0;

  protected decimalSeparator: string;

  protected thousandsSeparator: string;

  constructor(protected locale: RLocaleWithOptions) {
    this.formatter = new Intl.NumberFormat(locale.locale, locale.localeOptions);

    const parts = this.formatter.formatToParts(1234.56);
    this.thousandsSeparator = parts.find((p) => p.type === 'group')?.value || '';
    this.decimalSeparator = parts.find((p) => p.type === 'decimal')?.value || '.';
  }

  recreateFormatter() {
    this.locale.localeOptions.minimumIntegerDigits = this.maxWhole;
    this.locale.localeOptions.minimumFractionDigits = this.maxDecimals;
    this.formatter = new Intl.NumberFormat(this.locale.locale, this.locale.localeOptions);
  }

  format(value: number) {
    return this.formatter.format(value);
  }

  /** Number of digits in the integer and the fraction part of a formatted number; signs and separators not counted. */
  digits(value: number) {
    let whole = 0;
    let fraction = 0;
    this.formatter.formatToParts(value).forEach((part) => {
      if (part.type === 'integer') whole += part.value.length;
      else if (part.type === 'fraction') fraction += part.value.length;
    });
    return { whole, fraction };
  }

  getInteger(value: string) {
    return value.split(this.decimalSeparator)[0];
  }

  getFraction(value: string) {
    const s = value.split(this.decimalSeparator);
    return s.length > 1 ? s[1] : '';
  }
}

const measurements: Record<symbol, Measurement> = {};
const gridColumns: Record<symbol, symbol[]> = {};

export interface IntOptions extends CellOptions {
  /**
   * selected user locale for formatting the numbers. if not provided, default browser locale will be used
   */
  locale?: string | LocaleWithOptions;
  /**
   * pad the whole part of the number to specified number of characters. default 0. 'auto' will dynamically pad to
   * longest value encountered within the grid
   */
  padToLength?: number | 'auto';
}

/** Formats the value with the column's measurement; with `padToLength: 'auto'` it grows the measurement first. */
function formatMeasured(value: number | string, options: CellOptionsInternal<IntOptions>): string {
  const msr = measurements[options[columnIdOption]];
  if (Number.isNaN(Number.parseFloat(<string>value))) return String(value);

  if (options.padToLength === 'auto') {
    const { whole, fraction } = msr.digits(<number>value);
    // Intl.NumberFormat accepts at most 21 integer digits
    if (whole > msr.maxWhole && msr.maxWhole < 21) {
      msr.maxWhole = Math.min(whole, 21);
      msr.recreateFormatter();
      options.redrawColumn();
    }
    if (fraction > msr.maxDecimals) {
      msr.maxDecimals = fraction;
      msr.recreateFormatter();
      options.redrawColumn();
    }
  }
  return msr.format(<number>value);
}

const dim = (text: string) => `<span style="opacity: .5">${text}</span>`;

/** Escapes a formatted number; the leading zeros of its integer part and trailing zeros of its fraction are dim. */
function dimPadding(v: string, msr: Measurement): string {
  const whole = msr.getInteger(v);
  const fraction = v.length > whole.length ? v.substring(whole.length) : '';
  return (
    escapeHtml(whole).replace(/^(\D*?)(0[0\D]*)(?=\d)/, (_, sign, zeros) => `${sign}${dim(zeros)}`) +
    escapeHtml(fraction).replace(/0+$/, (zeros) => dim(zeros))
  );
}

export const float = (value: number | string, options: CellOptionsInternal<IntOptions>): string =>
  dimPadding(formatMeasured(value, options), measurements[options[columnIdOption]]);

export const int = (value: number | string, options: CellOptionsInternal<IntOptions>): string => {
  const msr = measurements[options[columnIdOption]];
  const v = formatMeasured(value, options);
  let fractionLen = msr.getFraction(v).length;
  if (fractionLen) fractionLen++; // include the decimal separator
  return dimPadding(v.substring(0, v.length - fractionLen), msr);
};

export function floatGridColumnCreate(gridId: symbol, options: CellOptionsInternal<IntOptions>) {
  const locale: RLocaleWithOptions = (
    isLocaleWithOptions(options.locale)
      ? { locale: options.locale.locale, localeOptions: { ...(options.locale.localeOptions ?? defaultLocaleOptions) } }
      : { locale: options.locale, localeOptions: { ...defaultLocaleOptions } }
  ) as RLocaleWithOptions;
  if (isNumber(options.padToLength) && options.padToLength > 0) {
    locale.localeOptions.minimumIntegerDigits = Math.min(options.padToLength, 21);
  }
  locale.localeOptions.maximumFractionDigits = locale.localeOptions.maximumFractionDigits ?? 20;
  measurements[options[columnIdOption]] = new Measurement(locale);

  // remember the column so that we may clean up later
  if (!(gridId in gridColumns)) gridColumns[gridId] = [];
  gridColumns[gridId].push(options[columnIdOption]);
}

export function floatGridColumnDestroy(gridId: symbol, options: CellOptionsInternal<IntOptions>) {
  const columnId = options[columnIdOption];
  delete measurements[columnId];
  gridColumns[gridId] = gridColumns[gridId]?.filter((id) => id !== columnId);
}

export function floatGridDestroy(gridId: symbol) {
  gridColumns[gridId]?.forEach((columnId) => delete measurements[columnId]);
  delete gridColumns[gridId];
}
