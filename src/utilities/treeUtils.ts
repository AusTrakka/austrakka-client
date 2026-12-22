import { SAMPLE_ID_FIELD } from '../constants/metadataConsts';
import type { Field, ProjectFieldColours, ProjectViewField } from '../types/dtos';
import type {
  FieldAndColourScheme,
  PhylocanvasLegends,
  PhylocanvasMetadata,
} from '../types/phylocanvas.interface';
import type { Sample } from '../types/sample.interface';
import { colourForValue, getDefaultScheme, resolveColourMap } from './colourUtils';
import { getProjectFieldColours } from './projectColourUtils';
import { renderValue } from './renderUtils';

const NOT_VISUALISED = 'rgba(0,0,0,0)';

export function buildTreeColours(
  fields: Field[],
  fieldUniqueValues: Record<string, string[] | null>,
  selectedSchemes: FieldAndColourScheme,
  scheme: ProjectFieldColours[] | null,
  viewFields: ProjectViewField[] | null | undefined,
) {
  const legends: PhylocanvasLegends = {};

  for (const field of fields) {
    if (!field.canVisualise) continue;

    const col = field.columnName;
    const fieldColours = getProjectFieldColours(scheme, viewFields, col);

    legends[col] = resolveColourMap(
      fieldUniqueValues[col] ?? [],
      selectedSchemes[col] ?? getDefaultScheme(!!fieldColours?.assigned),
      fieldColours,
    );
  }

  const colourFor = (field: Field, value: string | null | undefined): string =>
    field.canVisualise ? colourForValue(legends[field.columnName], value) : NOT_VISUALISED;

  return { legends, colourFor };
}

export default function mapMetadataToPhylocanvas(
  dataArray: Sample[],
  fieldInformation: Field[],
  fieldUniqueValues: Record<string, string[] | null>,
  colorSchemeSelected: FieldAndColourScheme,
  scheme: ProjectFieldColours[] | null,
  viewFields: ProjectViewField[] | null | undefined,
) {
  const { legends, colourFor } = buildTreeColours(
    fieldInformation,
    fieldUniqueValues,
    colorSchemeSelected,
    scheme,
    viewFields,
  );

  const result: PhylocanvasMetadata = {};
  for (const sample of dataArray) {
    const sampleName = sample[SAMPLE_ID_FIELD];
    result[sampleName] = {};
    for (const fi of fieldInformation) {
      const raw = sample[fi.columnName];
      const label = renderValue(raw ?? 'null', fi.columnName, fi.primitiveType!);
      result[sampleName][fi.columnName] = {
        colour: colourFor(fi, raw),
        label: label ?? '',
      };
    }
  }
  return { result, legends };
}
