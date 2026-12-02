import * as d3 from 'd3';
import { Theme } from '../assets/themes/theme';
import {
  allColorSchemes,
  discreteColorSchemes,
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

export function resolveColourMap(
  fieldValues: string[],
  schemeName: string,
  colorMapping?: Record<string, string>,
): Record<string, string> {
  if (colorMapping) {
    return Object.fromEntries(
      fieldValues.map((v) => [
        v,
        isNullOrEmpty(v)
          ? NULL_COLOUR
          : (colorMapping[v] ?? `hsl(${Math.floor(Math.random() * 360)}, 70%, 70%)`),
      ]),
    );
  }

  const scheme = discreteColorSchemes[schemeName] ?? allColorSchemes[schemeName];
  if (valueMappedColorSchemes.has(schemeName)) {
    return Object.fromEntries(
      fieldValues.map((v) => [
        v,
        isNullOrEmpty(v) ? NULL_COLOUR : (scheme as d3.ScaleOrdinal<string, string>)(v),
      ]),
    );
  }

  const scale = discreteColorSchemes[schemeName];
  scale.domain(fieldValues);
  return Object.fromEntries(fieldValues.map((v) => [v, isNullOrEmpty(v) ? NULL_COLOUR : scale(v)]));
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
