import type { ProjectFieldColours, ProjectViewField } from '../types/dtos';

export interface ProjectFieldColoursMapping {
  assigned?: Record<string, string>;
  allValues: string[];
}

export function getProjectFieldColours(
  scheme: ProjectFieldColours[] | null,
  viewFields: ProjectViewField[] | null | undefined,
  columnName: string | null | undefined,
): ProjectFieldColoursMapping | undefined {
  if (!scheme?.length || !columnName) return undefined;

  const fieldName =
    viewFields?.find((field) => field.columnName === columnName)?.projectFieldName ?? columnName;

  const fieldScheme = scheme.find((field) => field.fieldName === fieldName);

  if (!fieldScheme) return undefined;

  const assigned: Record<string, string> = {};

  for (const value of fieldScheme.validValuesColours) {
    if (value.colour) {
      assigned[value.value] = value.colour;
    }
  }

  if (fieldScheme.nullValueColour) {
    assigned[''] = fieldScheme.nullValueColour;
  }

  return {
    assigned: Object.keys(assigned).length > 0 ? assigned : undefined,
    allValues: fieldScheme.validValuesColours.map((value) => value.value),
  };
}

export function hasProjectFieldColours(
  fieldColours: ProjectFieldColoursMapping | undefined,
): boolean {
  return Object.keys(fieldColours?.assigned ?? {}).length > 0;
}

export const getProjectColourSwatches = (
  fieldColours: ReturnType<typeof getProjectFieldColours>,
): string[] => {
  // Find the property that is a plain object (the value -> colour map),
  // skipping the array of values
  const colourMap = (Object.values(fieldColours ?? {}) as unknown[]).find(
    (v): v is Record<string, string> => typeof v === 'object' && v !== null && !Array.isArray(v),
  );

  if (!colourMap) return [];

  return Object.entries(colourMap).map(([, colour]) => colour);
};
