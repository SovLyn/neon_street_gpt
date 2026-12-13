import { palettes, presets } from './themes';
import type { Settings } from './types';

const defaultSeed = 91;
const maxSeed = 0xffff_ffff;
const decimal = /^(?:\d+(?:\.\d*)?|\.\d+)$/;
const unsignedInteger = /^\d+$/;

function parse(value: string | null, pattern: RegExp): number {
  return value !== null && value === value.trim() && pattern.test(value) ? Number(value) : NaN;
}

function validHour(hour: number): boolean {
  return Number.isFinite(hour) && hour >= 0 && hour < 24;
}

function validIndex(value: number, max: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= max;
}

export function readSettings(): Settings {
  const params = new URL(window.location.href).searchParams;
  const defaults = presets[0];
  const hour = parse(params.get('hour'), decimal);
  const rain = params.get('rain');
  const theme = parse(params.get('theme'), unsignedInteger);
  const seed = parse(params.get('seed'), unsignedInteger);

  return {
    hour: validHour(hour) ? hour : defaults.hour,
    rain: rain === '1' ? true : rain === '0' ? false : defaults.rain,
    theme: validIndex(theme, palettes.length - 1) ? theme : defaults.theme,
    seed: validIndex(seed, maxSeed) ? seed : defaultSeed,
    auto: false,
    photo: false,
  };
}

export function saveSettings(settings: Settings): string {
  const url = new URL(window.location.href);
  const defaults = presets[0];
  const hour = validHour(settings.hour) ? settings.hour : defaults.hour;
  // Rounding just before midnight must not produce an invalid hour of 24.
  const roundedHour = Math.min(Math.round(hour * 10_000), 239_999) / 10_000;
  url.searchParams.set('hour', String(roundedHour));
  url.searchParams.set('rain', (typeof settings.rain === 'boolean' ? settings.rain : defaults.rain) ? '1' : '0');
  url.searchParams.set('theme', String(validIndex(settings.theme, palettes.length - 1) ? settings.theme : defaults.theme));
  url.searchParams.set('seed', String(validIndex(settings.seed, maxSeed) ? settings.seed : defaultSeed));
  window.history.replaceState(window.history.state, '', url.href);
  return url.href;
}
