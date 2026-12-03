import { SAMPLE_ID_FIELD } from '../constants/metadataConsts';
import { defaultDiscreteColorScheme } from '../constants/schemes';
import type { Field } from '../types/dtos';
import type {
  FieldAndColourScheme,
  PhylocanvasLegends,
  PhylocanvasMetadata,
} from '../types/phylocanvas.interface';
import type { Sample } from '../types/sample.interface';
import { createColourMapping } from './colourUtils';
import { renderValue } from './renderUtils';

export default function mapMetadataToPhylocanvas(
  dataArray: Sample[],
  fieldInformation: Field[],
  fieldUniqueValues: Record<string, string[] | null>,
  colorSchemeSelected: FieldAndColourScheme,
  identifierField: string = SAMPLE_ID_FIELD,
) {
  // Create categorical colour palettes based on unique values
  // Note that to create numeric schemes we would need to know the max and min values
  // and some fields have a natural min and natural max regardless of data
  const fieldPalettes: PhylocanvasLegends = {};

  fieldInformation
    .filter((fi) => fi.canVisualise)
    .forEach((fi) => {
      fieldPalettes[fi.columnName] = createColourMapping(
        fieldUniqueValues[fi.columnName] ?? [],
        colorSchemeSelected[fi.columnName] ?? defaultDiscreteColorScheme,
      );
    });

  const result: PhylocanvasMetadata = {};
  for (const sample of dataArray) {
    const sampleName = sample[identifierField];
    result[sampleName] = {};
    fieldInformation.forEach((fi) => {
      const value = sample[fi.columnName] ?? 'null';
      const colour = fi.canVisualise ? fieldPalettes[fi.columnName][value] : 'rgba(0,0,0,0)';
      const label: string | undefined = renderValue(value, fi.columnName, fi.primitiveType!);
      result[sampleName][fi.columnName] = {
        colour,
        label: label ?? '',
      };
    });
  }
  const metadataAndLegends = {
    result,
    legends: fieldPalettes,
  };
  return metadataAndLegends;
}
