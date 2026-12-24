import type { SvgIconComponent } from '@mui/icons-material';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import { FieldTypes } from '../../constants/fieldTypes';
import type { Field } from '../../types/dtos';

export const DOCS_URL = `/docs/Web-Interface/DataViews/data-summary-table`;

export enum TableOrientation {
  FieldsHorizontal = 'fieldsHorizontal', // Aggregation fields are shown as columns
  FieldsVertical = 'fieldsVertical', // Aggregation fields are shown as rows
}
export const BLANK_GROUP_VALUE = '-';
export const OTHER_GROUP_VALUE = 'Other';
export const GROUP_KEY_SEPARATOR = '_'; // Can change this to something more unique (like a unicode character)
export const ALL_SAMPLES_KEY = 'all';
export const UNAVAILABLE_FIELDS = new Set<string>(['']);
export const TOTAL_FIELD = '__totalCount'; // Special field for total row count
export const TOTAL_FIELD_LABEL = 'Total Records';
export const RECORD_COUNT_FALLBACK_KEY = '__record_count__';

export enum DateGranularity {
  Year = 'year',
  Month = 'month',
  Week = 'week',
  Day = 'day',
}

export const DATE_GRANULARITY_LABELS: Record<DateGranularity, string> = {
  [DateGranularity.Year]: 'Year',
  [DateGranularity.Month]: 'Month',
  [DateGranularity.Week]: 'Week',
  [DateGranularity.Day]: 'Day',
};

export type RowRecord = Record<string, string | number | boolean | Date | null | undefined>;
export enum AggregationType {
  Total = 'total',
  NonEmpty = 'nonEmpty',
  Empty = 'empty',
  Unique = 'unique',
  Min = 'min',
  Max = 'max',
  Mean = 'mean',
  Median = 'median',
  Sum = 'sum',
}

export const AGG_TYPE_DEFAULT: AggregationType[] = [
  // AggregationType.Total,
  AggregationType.Empty,
  AggregationType.NonEmpty,
  AggregationType.Unique,
];

const AGG_TYPE_NUMERIC: AggregationType[] = [
  AggregationType.Sum,
  AggregationType.Min,
  AggregationType.Max,
  AggregationType.Mean,
  AggregationType.Median,
];

export const AGG_TYPE_LABELS: Record<AggregationType, string> = {
  [AggregationType.Total]: 'Total',
  [AggregationType.NonEmpty]: 'Non-empty',
  [AggregationType.Empty]: 'Empty',
  [AggregationType.Unique]: 'Unique values',
  [AggregationType.Min]: 'Minimum',
  [AggregationType.Max]: 'Maximum',
  [AggregationType.Mean]: 'Mean',
  [AggregationType.Median]: 'Median',
  [AggregationType.Sum]: 'Sum',
};

export const FIELD_TYPE_AGGREGATION_TYPES: Record<FieldTypes, AggregationType[]> = {
  [FieldTypes.STRING]: [...AGG_TYPE_DEFAULT],
  [FieldTypes.DATE]: [...AGG_TYPE_DEFAULT],
  [FieldTypes.BOOLEAN]: [...AGG_TYPE_DEFAULT],
  [FieldTypes.INTEGER]: [...AGG_TYPE_DEFAULT, ...AGG_TYPE_NUMERIC],
  [FieldTypes.DECIMAL]: [...AGG_TYPE_DEFAULT, ...AGG_TYPE_NUMERIC],
};

// Set of aggregation types that can be summed across groups for the footer row
export const SUMMABLE_AGGREGATION_TYPES = new Set<AggregationType>([
  AggregationType.Total,
  AggregationType.NonEmpty,
  AggregationType.Empty,
  AggregationType.Unique,
  AggregationType.Sum,
]);

// Pure row-count aggregation types that can be used for relative percentage calculations
export const ROW_COUNT_AGGREGATION_TYPES = new Set<AggregationType>([
  AggregationType.Total,
  AggregationType.NonEmpty,
  AggregationType.Empty,
]);

export type FieldTypeMap = Record<string, FieldTypes>;

// Group-by configuration maps
export type GroupByGranularityMap = Record<string, DateGranularity>; // DATE
export type GroupByBinSizeMap = Record<string, number>; // NUMBER/DOUBLE
export type GroupByTopNMap = Record<string, number>; // STRING/DATE/NUMBER/DOUBLE)

// Initial pivot config state
export interface PivotConfig {
  groupByFields: string[];
  displayFields: string[];
  selectedAggregations: Record<string, AggregationType[]>;
  groupByGranularity: GroupByGranularityMap;
  groupByBinSize: GroupByBinSizeMap;
  showTotalCountFooter: boolean;
  showAggFieldsAsRows: boolean;
  showRelativePercentages: boolean;
  hideEmptyNullGroups: boolean;
  groupByTopNSize: GroupByTopNMap;
  groupByTopNGlobal: Record<string, boolean>;
}

export interface PivotGroup {
  key: string; // composite key across all group-by fields (or all_samples key if no group-by fields are selected)
  groupValues: Record<string, string>;
  rowCount: number;
  counts: Record<string, Partial<Record<AggregationType, number | null>>>;
  rowCountPercentage?: number;
  percentages?: Record<string, Partial<Record<AggregationType, number | null>>>;
}

export interface PivotOptions {
  showRelativePercentages?: boolean;
  hideEmptyNullGroups?: boolean;
}

export const INITIAL_PIVOT_CONFIG: PivotConfig = {
  groupByFields: [],
  displayFields: [],
  selectedAggregations: {},
  groupByGranularity: {},
  groupByBinSize: {},
  showTotalCountFooter: true,
  showRelativePercentages: false,
  showAggFieldsAsRows: true,
  hideEmptyNullGroups: false,
  groupByTopNSize: {},
  groupByTopNGlobal: {},
};

export const KNOWN_FIELD_TYPES = new Set<string>(Object.values(FieldTypes));

export interface PreConfiguredReport {
  id: string;
  name: string;
  icon: SvgIconComponent;
  description: string;
  getConfig: (fields: Field[]) => PivotConfig;
}

export const preConfiguredReports: readonly PreConfiguredReport[] = [
  {
    id: 'metadata-completeness',
    name: 'Metadata completeness',
    icon: FactCheckIcon,
    description: 'Shows a row for each field and how many values are filled vs empty',
    getConfig: (fields) => {
      const columnNames = fields.map((f) => f.columnName);

      return {
        ...INITIAL_PIVOT_CONFIG,
        displayFields: columnNames,
        selectedAggregations: Object.fromEntries(
          columnNames.map((c) => [c, [AggregationType.NonEmpty, AggregationType.Empty]]),
        ),
      };
    },
  },
];

export type SortState = { key: string; order: 1 | -1 } | null;

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const PINNED_LAST = new Set<unknown>([
  null,
  undefined,
  '',
  '—',
  BLANK_GROUP_VALUE,
  OTHER_GROUP_VALUE,
]);

function compare(a: unknown, b: unknown, order: 1 | -1) {
  const aLast = PINNED_LAST.has(a);
  const bLast = PINNED_LAST.has(b);
  if (aLast || bLast) return Number(aLast) - Number(bLast); // last in both directions
  const diff = Number(a) - Number(b);
  return order * (Number.isNaN(diff) ? collator.compare(String(a), String(b)) : diff);
}

export function sortPivotRows(
  rows: Record<string, unknown>[],
  sort: SortState,
  blockKeys: string[], // outermost first
) {
  if (!sort) return rows;
  const { key, order } = sort;

  // Determine which blocks are fixed based on the clicked column
  const clickedLevel = blockKeys.indexOf(key);
  const fixedKeys = clickedLevel === -1 ? blockKeys : blockKeys.slice(0, clickedLevel);

  // Compute the first occurrence of each block for all rows
  const firstSeen = new Map<string, number>();
  const blockPositions = new Map(
    rows.map((row, rowIndex) => {
      const positions = fixedKeys.map((_, level) => {
        const blockId = JSON.stringify(fixedKeys.slice(0, level + 1).map((k) => row[k]));
        if (!firstSeen.has(blockId)) firstSeen.set(blockId, rowIndex);
        return firstSeen.get(blockId)!;
      });
      return [row, positions];
    }),
  );

  // Sort by block position first, then by the clicked column
  return [...rows].sort((a, b) => {
    const aPositions = blockPositions.get(a)!;
    const bPositions = blockPositions.get(b)!;
    const level = aPositions.findIndex((position, i) => position !== bPositions[i]);

    return level === -1
      ? compare(a[key], b[key], order) // same block
      : aPositions[level] - bPositions[level]; // different blocks keep their order
  });
}
