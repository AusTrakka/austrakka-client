import * as d3 from 'd3';
import { Theme } from '../assets/themes/theme';
import {
  allColorSchemes,
  defaultDiscreteColorScheme,
  discreteColorSchemes,
  fallbackCandidateColours,
  PROJECT_COLOUR_SCHEME,
  rangeColorSchemes,
  valueMappedColorSchemes,
} from '../constants/schemes';
import type { Legend } from '../types/phylocanvas.interface';
import { isNullOrEmpty } from './dataProcessingUtils';

export const NULL_COLOUR = Theme.PrimaryGrey500;
export const OTHER_COLOUR = Theme.SecondaryMain200;

function getPaletteForRangeColorScheme(schemeName: string, values: string[]): Legend {
  const colorScale = rangeColorSchemes[schemeName];
  if (colorScale) {
    // Use d3.quantize to generate evenly spaced values over the domain [0, 1]
    const colours = d3.quantize(colorScale, values.length);
    const mapping: Legend = {};
    values.forEach((val, index) => {
      mapping[val] = colours[index];
    });
    return mapping;
  }
  return {};
}

function getPaletteForDiscreteColorScheme(schemeName: string, values: string[]): Legend {
  if (discreteColorSchemes[schemeName]) {
    const colorsScheme = discreteColorSchemes[schemeName];
    if (!valueMappedColorSchemes.has(schemeName)) {
      // This is not a colour scheme with pre-defined values; reset the domain
      colorsScheme.domain(values);
    }

    const mapping: Legend = {};
    values.forEach((val) => {
      mapping[val] = colorsScheme(val);
    });
    return mapping;
  }
  return {};
}

// Create a mapping of unique_values to colours
export function createColourMapping(uniqueValues: string[], colorScheme: string): Legend {
  // Check if the color scheme exists
  if (!allColorSchemes[colorScheme]) {
    throw new Error(`Color scheme ${colorScheme} not found`);
  }

  // filter out empty strings
  const values = uniqueValues.filter((val) => val !== '') ?? [];

  // create a palette of depending on the type of color scheme
  const mapping = rangeColorSchemes[colorScheme]
    ? getPaletteForRangeColorScheme(colorScheme, values)
    : getPaletteForDiscreteColorScheme(colorScheme, values);
  // We did not include null in the mapping

  if (uniqueValues.includes('')) {
    mapping[''] = NULL_COLOUR;
  }
  return mapping;
}

export const getDefaultScheme = (hasProjectColours: boolean) =>
  hasProjectColours ? PROJECT_COLOUR_SCHEME : defaultDiscreteColorScheme;

// Null-aware lookup so every adapter treats null/''/'null' the same way
export function colourForValue(
  map: Record<string, string>,
  value: string | null | undefined,
): string {
  if (isNullOrEmpty(value)) return map[''] ?? NULL_COLOUR;
  return map[value as string] ?? NULL_COLOUR;
}

export interface FieldColours {
  assigned?: Record<string, string>; // value to colour, includes '' for the null colour
  allValues: string[]; // every valid value, in the project's stable order
}

export function resolveColourMap(
  values: string[],
  selectedScheme: string,
  fieldColours?: FieldColours,
  explicitMapping?: Record<string, string>,
  alwaysApplyProject = false,
): Record<string, string> {
  const isProjectScheme = selectedScheme === PROJECT_COLOUR_SCHEME;
  const useProject = alwaysApplyProject || isProjectScheme;
  const schemeName = isProjectScheme ? defaultDiscreteColorScheme : selectedScheme;
  const overrides: Record<string, string> = {
    ...explicitMapping,
    ...(useProject ? fieldColours?.assigned : {}),
  };
  const slotValues = fieldColours?.allValues ?? [];

  if (!allColorSchemes[schemeName]) throw new Error(`Color scheme ${schemeName} not found`);

  const nullColour = overrides[''] ?? NULL_COLOUR;

  // Project-wide values keep their order and values not in the project list are appended in a
  // sorted order, so they don't depend on which subset a surface happens to be showing.
  const known = new Set(slotValues);
  const slotCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  const extras = values.filter((v) => !known.has(v)).sort(slotCollator.compare);
  const slots = [...new Set([...slotValues, ...extras])].filter((v) => !isNullOrEmpty(v));

  const isValueMapped = valueMappedColorSchemes.has(schemeName);

  let base: Record<string, string>;
  if (isValueMapped) {
    const scale = discreteColorSchemes[schemeName];
    base = Object.fromEntries(slots.map((v) => [v, scale(v)]));
  } else if (rangeColorSchemes[schemeName]) {
    base = getPaletteForRangeColorScheme(schemeName, slots);
  } else {
    base = getPaletteForDiscreteColorScheme(schemeName, slots);
  }

  // Avoid collisions with overrides and the null colour (not for value-mapped schemes)
  if (!isValueMapped && Object.keys(overrides).length > 0) {
    base = avoidCollisions(slots, base, overrides, nullColour, schemeName);
  }

  const colourFor = (value: string): string => {
    if (isNullOrEmpty(value)) return nullColour;
    if (Object.hasOwn(overrides, value)) return overrides[value];
    return base[value] ?? nullColour;
  };

  return Object.fromEntries(values.map((v) => [v, colourFor(v)]));
}

export function getColorArrayFromScheme(schemeName: string, count: number): string[] {
  if (!allColorSchemes[schemeName]) {
    throw new Error(`Color scheme ${schemeName} not found`);
  }

  // Range schemes (sequential, diverging, cyclic)
  if (rangeColorSchemes[schemeName]) {
    const scale = rangeColorSchemes[schemeName];
    return d3.quantize(scale, count);
  }

  // Discrete schemes (ordinal)
  if (discreteColorSchemes[schemeName]) {
    const scale = discreteColorSchemes[schemeName];

    // If it's not pre-mapped, generate a domain of dummy values to populate the range
    if (!valueMappedColorSchemes.has(schemeName)) {
      const dummyValues = Array.from({ length: count }, (_, i) => `_${i}`);
      scale.domain(dummyValues);
    }

    return Array.from({ length: count }, (_, i) => scale(`_${i}`));
  }

  return [];
}

export function generateColorSchemeThumbnail(schemeName: string): string[] {
  if (!allColorSchemes[schemeName]) return [];

  if (discreteColorSchemes[schemeName]) {
    const domain = discreteColorSchemes[schemeName].range();
    return domain.slice(0, 5);
  }

  return d3.quantize(rangeColorSchemes[schemeName], 5);
}

export function interpolateRgb(
  start: [number, number, number],
  end: [number, number, number],
  t: number,
): string {
  const r = Math.round(start[0] + (end[0] - start[0]) * t);
  const g = Math.round(start[1] + (end[1] - start[1]) * t);
  const b = Math.round(start[2] + (end[2] - start[2]) * t);
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const bigint = parseInt(clean, 16);
  return [(bigint >> 16) & 255, (bigint >> 8) & 255, bigint & 255];
}

export function normaliseHex(input: string): string | null {
  const HEX_REGEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
  const match = HEX_REGEX.exec(input.trim());
  if (!match) return null;
  let hex = match[1].toUpperCase();
  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((c) => c + c)
      .join('');
  }
  return `#${hex}`;
}

export const tint = (colour: string, percent = 15) =>
  `color-mix(in srgb, ${colour} ${percent}%, white)`;

// Checks if two colours are the same
export const sameColour = (colourA?: string | null, colourB?: string | null) =>
  (colourA ?? null)?.toLowerCase() === (colourB ?? null)?.toLowerCase();

const MIN_DISTANCE = 20; // CIE76 distance

const colourDistance = (a: string, b: string): number => {
  const x = d3.lab(a);
  const y = d3.lab(b);
  return Math.hypot(x.l - y.l, x.a - y.a, x.b - y.b);
};

// For each non-overridden slot whose scheme colour is too close to an assigned colour (or the null
// colour), step forward through the scheme until one is clear. Slot order is stable, so results are too.
function avoidCollisions(
  slots: string[],
  base: Record<string, string>,
  overrides: Record<string, string>,
  nullColour: string,
  schemeName: string,
): Record<string, string> {
  // Candidate pool: the selected scheme first, then the fallback palettes, de-duplicated by hex
  const schemeColours = getColorArrayFromScheme(schemeName, slots.length + 10);
  const pool = [
    ...new Map(
      [...schemeColours, ...fallbackCandidateColours].map((c) => [c.toLowerCase(), c]),
    ).values(),
  ];

  // Colours already claimed: assigned ones, the null colour, then each pick as we go
  const used = [...Object.values(overrides), nullColour];
  const minDist = (c: string) => Math.min(...used.map((u) => colourDistance(c, u)));

  const result = { ...base };
  slots.forEach((value, i) => {
    if (Object.hasOwn(overrides, value)) return;

    // The slot's own scheme colour first, then the pool starting at this slot's position
    const candidates = [base[value], ...pool.map((_, s) => pool[(i + s) % pool.length])];

    // First candidate that is clearly different; otherwise the most different one available
    const pick =
      candidates.find((c) => minDist(c) >= MIN_DISTANCE) ??
      candidates.reduce((a, b) => (minDist(b) > minDist(a) ? b : a));

    result[value] = pick;
    used.push(pick);
  });
  return result;
}
