import { CustomFilterOperators } from '../components/DataFilters/fieldTypeOperators';
import { HAS_SEQUENCES } from '../constants/metadataConsts';
import type { ProjectFieldColours } from '../types/dtos';
import type { Sample } from '../types/sample.interface';

export enum CountMetric {
  MISSING = 'Missing',
  PRESENT = 'Present',
}

export function isNullOrEmpty(value: any) {
  // null, undefined, empty; but not false or 0
  return value == null || value === '';
}

// Function to aggregate counts of objects in an array, on a certain property
export interface CountRow {
  value: string;
  count: number;
}

export function aggregateArrayObjects(
  property: string,
  array: Array<any>,
  nullPropertyName: string | null = null,
): CountRow[] {
  if (!array || !Array.isArray(array)) {
    return [];
  }

  const aggregatedCounts = [];
  const map = new Map();

  for (let i = 0; i < array.length; i += 1) {
    const item = array[i];

    if (item && typeof item === 'object' && property in item) {
      let value = item[property];
      if (nullPropertyName && isNullOrEmpty(value)) value = nullPropertyName;
      if (map.has(value)) {
        map.set(value, map.get(value) + 1);
      } else {
        map.set(value, 1);
      }
    }
  }

  for (const [key, value] of map) {
    const obj = { value: key, count: value };
    aggregatedCounts.push(obj);
  }

  // If null or nullPropertyName values are present, sort them to the start of the list
  // Otherwise sort by count descending
  aggregatedCounts.sort((a, b) => {
    if (isNullOrEmpty(a.value) || a.value === nullPropertyName) return -1;
    if (isNullOrEmpty(b.value) || b.value === nullPropertyName) return 1;
    return b.count - a.count;
  });

  return aggregatedCounts;
}

export function countPresentOrMissing(property: string, array: Array<any>) {
  if (!array || !Array.isArray(array)) {
    return [
      { status: CountMetric.PRESENT, sampleCount: 0 },
      { status: CountMetric.MISSING, sampleCount: 0 },
    ];
  }

  let presentCount = 0;
  array.forEach((item) => {
    if (item && typeof item === 'object' && property in item) {
      const value = item[property];
      // Note that false counts as present
      if (!isNullOrEmpty(value)) {
        presentCount += 1;
      }
    }
  });

  return [
    { status: CountMetric.PRESENT, sampleCount: presentCount },
    { status: CountMetric.MISSING, sampleCount: array.length - presentCount },
  ];
}

export function hasSequence(sample: Sample): boolean {
  return String(sample?.[HAS_SEQUENCES]).toLowerCase() === 'true';
}

export function countHasSequence(data: Sample[]) {
  let trueCount = 0;
  data.forEach((item) => {
    if (hasSequence(item)) {
      trueCount += 1;
    }
  });

  return [
    { status: CountMetric.PRESENT, sampleCount: trueCount },
    { status: CountMetric.MISSING, sampleCount: data.length - trueCount },
  ];
}

// Get max or min for any object kind that implements comparison
export const maxObj = (arr: any[]) => arr.reduce((a, b) => (a > b ? a : b));
export const minObj = (arr: any[]) => arr.reduce((a, b) => (a < b ? a : b));

// For use in sorting by multiple properties
// E.g. compareProperties(a, b, [[(x) => x.name, 1], [(x) => x.age, -1]])
export function compareProperties(
  a: any,
  b: any,
  transformFunctions: [(a: any) => any, number][],
): number {
  if (isNullOrEmpty(a) && isNullOrEmpty(b)) return 0;
  for (const [transform, sign] of transformFunctions) {
    const transformedA = transform(a);
    const transformedB = transform(b);
    if (isNullOrEmpty(transformedA) && isNullOrEmpty(transformedB)) continue; // next transform
    if (isNullOrEmpty(transformedA)) return 1; // nulls last, regardless of asc/desc
    if (isNullOrEmpty(transformedB)) return -1;
    if (transformedA < transformedB) return -sign;
    if (transformedA > transformedB) return sign;
  }
  return 0;
}

interface CategoryResult {
  category: string;
  count: number;
}

interface TopCategoriesResult {
  categories: CategoryResult[];
  other?: {
    count: number;
    categories: string[]; // which original categories were grouped into "Other"
  };
}

// Function to get top X categories based on categoryLimit prop,
// grouping the remainder into an "Other" bucket
export function topCategories(
  data: any[],
  field: string,
  categoryLimit?: number,
  keepEmpty = false,
): TopCategoriesResult {
  const categoryCounts: Record<string, number> = {};
  for (const item of data) {
    const isEmpty = isNullOrEmpty(item[field]);
    if (categoryLimit && isEmpty && !keepEmpty) continue;
    const value = isEmpty ? '' : item[field];
    categoryCounts[value] = (categoryCounts[value] || 0) + 1;
  }

  const sortedCategories = Object.entries(categoryCounts)
    .sort(([, countA], [, countB]) => countB - countA)
    .map(([category, count]) => ({ category, count }));

  if (!categoryLimit) {
    return { categories: sortedCategories };
  }

  const topCategories = sortedCategories.slice(0, categoryLimit);
  const remaining = sortedCategories.slice(categoryLimit);

  if (remaining.length === 0) {
    return { categories: topCategories };
  }

  const otherCount = remaining.reduce((sum, c) => sum + c.count, 0);
  const otherCategoryNames = remaining.map((c) => c.category);

  return {
    categories: topCategories,
    other: {
      count: otherCount,
      categories: otherCategoryNames,
    },
  };
}

// Filter data based on array of field/value pairs to exclude
export function filterExcluded(data: any[], exclude?: { field: string; value: string }[]) {
  if (!exclude || exclude.length === 0) return data;
  return data.filter((item) => {
    for (const { field, value } of exclude) {
      if (value === CustomFilterOperators.NULL_OR_EMPTY) {
        if (isNullOrEmpty(item[field])) {
          return false; // Exclude if null or empty
        }
      } else if (value === CustomFilterOperators.NOT_NULL_OR_EMPTY) {
        if (!isNullOrEmpty(item[field])) {
          return false; // Exclude if not null or empty
        }
      } else {
        if (item[field] === value) {
          return false; // Exclude if value matches
        }
      }
    }
    return true; // Keep
  });
}

// Filter data based on array of field/value pairs to include
// This is currently inclusive AND as this is how filters are applied in sample table
// Can extend to OR or other logic if needed in the future (and if sample table supports this it)
export function filterIncluded(data: any[], include?: { field: string; value: string }[]) {
  if (!include || include.length === 0) return data;
  return data.filter((item) => {
    for (const { field, value } of include) {
      if (value === CustomFilterOperators.NULL_OR_EMPTY) {
        if (!isNullOrEmpty(item[field])) {
          return false; // Exclude if not null or empty
        }
      } else if (value === CustomFilterOperators.NOT_NULL_OR_EMPTY) {
        if (isNullOrEmpty(item[field])) {
          return false; // Exclude if null or empty
        }
      } else {
        if (item[field] !== value) {
          return false; // If any field does not match, exclude
        }
      }
    }
    return true; // All fields matched, include
  });
}

// Function to strip out all columns except some, based on array of column names to keep
export function pruneColumns(data: any[], columnsToKeep: string[]) {
  if (!columnsToKeep || columnsToKeep.length === 0) return data;
  return data.map((item) => {
    const newItem = { ...item };
    for (const key of Object.keys(newItem)) {
      if (!columnsToKeep.includes(key)) {
        delete newItem[key];
      }
    }
    return newItem;
  });
}

export function getSharedProjectNames(raw: string | undefined): string[] {
  if (!raw) return [];
  const groups: string[] = JSON.parse(raw);
  return groups;
}

// Returns a sorted copy: fields by name, and each field's values by value
export const sortColourScheme = (fields: ProjectFieldColours[]): ProjectFieldColours[] => {
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

  return [...fields]
    .sort((a, b) => collator.compare(a.fieldName, b.fieldName))
    .map((f) => ({
      ...f,
      validValuesColours: [...f.validValuesColours].sort((a, b) =>
        collator.compare(a.value, b.value),
      ),
    }));
};
