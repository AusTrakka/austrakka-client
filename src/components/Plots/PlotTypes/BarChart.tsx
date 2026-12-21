import { Box, FormControl, InputLabel, MenuItem, Select, TextField } from '@mui/material';
import { useEffect, useMemo, useState } from 'react';
import type { TopLevelSpec } from 'vega-lite';
import { selectProjectMetadataFields } from '../../../app/projectMetadataSlice';
import { useAppSelector } from '../../../app/store';
import { FieldTypes } from '../../../constants/fieldTypes';
import { PROJECT_COLOUR_SCHEME } from '../../../constants/schemes';
import type { ProjectViewField } from '../../../types/dtos';
import type PlotTypeProps from '../../../types/plottypeprops.interface';
import { getDefaultScheme } from '../../../utilities/colourUtils';

import {
  buildVegaColourSpec,
  getStartingField,
  setFieldInSpec,
} from '../../../utilities/plotUtils';
import {
  getProjectColourSwatches,
  getProjectFieldColours,
  hasProjectFieldColours,
} from '../../../utilities/projectColourUtils';
import { useStateFromSearchParamsForPrimitive } from '../../../utilities/stateUtils';
import { useProjectColourData } from '../../ProjectSettings/useProjectColourMapping';
import ColorSchemeSelector from '../../Trees/TreeControls/SchemeSelector';
import VegaDataPlot from '../VegaDataPlot';

// We will check for these in order in the given dataset, and use the first found as default
// Possible enhancement: allow preferred field to be specified in the database, overriding these
const preferredCatFields = [
  'cgMLST',
  'MLST',
  'ST',
  'Serotype',
  'SNP_cluster',
  'Lineage_family',
  'Jurisdiction',
];

const defaultSpec: TopLevelSpec = {
  $schema: 'https://vega.github.io/schema/vega-lite/v5.json',
  description: 'A generic bar chart with selectable categorical axis.',
  data: { name: 'inputdata' },
  width: 'container',
  mark: { type: 'bar', tooltip: true },
  encoding: {
    x: {
      field: '', // must be replaced
      type: 'nominal',
    },
    y: {
      aggregate: 'count',
    },
  },
};

function BarChart(props: PlotTypeProps) {
  const { customSpec, projectAbbrev, setPlotErrorMsg } = props;
  const [spec, setSpec] = useState<TopLevelSpec | null>(null);
  const { fields, fieldUniqueValues } = useAppSelector((state) =>
    selectProjectMetadataFields(state, projectAbbrev),
  );
  const [categoricalFields, setCategoricalFields] = useState<string[]>([]);
  const [xAxisField, setXAxisField] = useStateFromSearchParamsForPrimitive<string>(
    'xAxisField',
    '',
  );
  const [colourField, setColourField] = useStateFromSearchParamsForPrimitive<string>(
    'colourField',
    'none',
  );
  const [colourScheme, setColourScheme] = useStateFromSearchParamsForPrimitive<string>(
    'colourScheme',
    '',
  );
  const [stackType, setStackType] = useStateFromSearchParamsForPrimitive<string>(
    'stackType',
    'zero',
  );
  const [fontSize, setFontSize] = useStateFromSearchParamsForPrimitive<number>('fontSize', 11);

  // Project colour scheme
  const { scheme, viewFields, ready } = useProjectColourData(projectAbbrev);
  const fieldColours = useMemo(
    () => getProjectFieldColours(scheme, viewFields, colourField),
    [scheme, viewFields, colourField],
  );
  const projectSchemeEnabled = hasProjectFieldColours(fieldColours);

  // Project scheme is the default for fields that have colours
  const effectiveScheme =
    colourScheme === '' || (colourScheme === PROJECT_COLOUR_SCHEME && !projectSchemeEnabled)
      ? getDefaultScheme(projectSchemeEnabled)
      : colourScheme;

  // Set spec on load
  useEffect(() => {
    if (customSpec && customSpec.length > 0) {
      setSpec(JSON.parse(customSpec) as TopLevelSpec);
    } else {
      setSpec(defaultSpec);
    }
  }, [customSpec]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: historic
  useEffect(() => {
    if (fields && fields.length > 0) {
      const localCatFields: ProjectViewField[] = fields.filter(
        (field) =>
          field.canVisualise &&
          (field.primitiveType === FieldTypes.STRING || field.primitiveType === null),
      );
      setCategoricalFields(localCatFields.map((field) => field.columnName));
      // Note we do not set a preferred starting colour field; starting value is None
      // Mandatory fields: one categorical field
      if (localCatFields.length === 0) {
        setPlotErrorMsg('No visualisable categorical fields found in project, cannot render plot');
        return;
      }
      // If the URL does not specify a mandatory field, try to set the preferred field
      if (xAxisField === '') {
        setXAxisField(getStartingField(preferredCatFields, localCatFields));
      }
    }
  }, [fields, setPlotErrorMsg]);

  useEffect(() => {
    const addXAxisToSpec = (oldSpec: TopLevelSpec | null): TopLevelSpec | null =>
      setFieldInSpec(oldSpec, 'x', xAxisField);

    if (xAxisField.length > 0) {
      setSpec(addXAxisToSpec);
    }
  }, [xAxisField]);

  useEffect(() => {
    if (!fieldUniqueValues || !ready) return;
    setSpec((oldSpec) =>
      buildVegaColourSpec(oldSpec, {
        colourField,
        uniqueValues: fieldUniqueValues[colourField] ?? [],
        selectedScheme: effectiveScheme,
        fieldColours,
        opacity: 1,
      }),
    );
  }, [colourField, effectiveScheme, fieldUniqueValues, ready, fieldColours]);

  useEffect(() => {
    const setStackTypeInSpec = (oldSpec: TopLevelSpec | null): TopLevelSpec | null => {
      if (oldSpec === null) return null;
      const newSpec: any = { ...oldSpec };

      newSpec.encoding = { ...(oldSpec as any).encoding };
      newSpec.encoding.y = { ...(oldSpec as any).encoding.y };
      newSpec.encoding.y.stack = stackType;

      return newSpec as TopLevelSpec;
    };

    setSpec(setStackTypeInSpec);
  }, [stackType]);

  useEffect(() => {
    const setFontSizeInSpec = (oldSpec: TopLevelSpec | null): TopLevelSpec | null => {
      if (oldSpec === null) return null;
      const newSpec: any = { ...oldSpec };
      newSpec.config = {
        ...oldSpec.config,
        axis: { ...oldSpec.config?.axis, labelFontSize: fontSize, titleFontSize: fontSize },
        legend: { ...oldSpec.config?.legend, labelFontSize: fontSize, titleFontSize: fontSize },
        header: { ...oldSpec.config?.header, labelFontSize: fontSize, titleFontSize: fontSize },
      };

      return newSpec as TopLevelSpec;
    };

    setSpec(setFontSizeInSpec);
  }, [fontSize]);

  const renderControls = () => (
    <Box sx={{ float: 'right', marginX: 10 }}>
      <FormControl size="small" sx={{ marginX: 1, marginTop: 1 }}>
        <InputLabel id="x-axis-select-label">X-Axis</InputLabel>
        <Select
          labelId="x-axis-select-label"
          id="x-axis-select"
          value={xAxisField}
          label="X-Axis"
          onChange={(e) => setXAxisField(e.target.value)}
        >
          {categoricalFields.map((field) => (
            <MenuItem key={field} value={field}>
              {field}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      <FormControl size="small" sx={{ marginX: 1, marginTop: 1 }}>
        <InputLabel id="colour-field-select-label">Colour</InputLabel>
        <Select
          labelId="colour-field-select-label"
          id="colour-field-select"
          value={colourField}
          label="Colour"
          onChange={(e) => {
            const newField = e.target.value;
            setColourField(newField);

            // Only reset to auto if the new field has project colours to switch to
            if (hasProjectFieldColours(getProjectFieldColours(scheme, viewFields, newField))) {
              setColourScheme('');
            }
          }}
        >
          <MenuItem value="none">None</MenuItem>
          {categoricalFields.map((field) => (
            <MenuItem key={field} value={field}>
              {field}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      {colourField !== 'none' && (
        <ColorSchemeSelector
          selectedScheme={effectiveScheme}
          onColourChange={(newColor) => setColourScheme(newColor)}
          variant="outlined"
          size="small"
          showProjectColoursOption={projectSchemeEnabled}
          projectColours={getProjectColourSwatches(fieldColours)}
        />
      )}
      <FormControl size="small" sx={{ marginX: 1, marginTop: 1 }}>
        <InputLabel id="colour-field-select-label">Chart type</InputLabel>
        <Select
          labelId="colour-field-select-label"
          id="colour-field-select"
          value={stackType}
          label="Colour"
          onChange={(e) => setStackType(e.target.value)}
        >
          <MenuItem value="zero">Stacked</MenuItem>
          <MenuItem value="normalize">Proportional</MenuItem>
        </Select>
      </FormControl>
      <FormControl size="small" sx={{ marginX: 1, marginTop: 1, width: 80 }}>
        <TextField
          sx={{ padding: 0 }}
          type="number"
          id="font-size-select"
          label="Font Size"
          size="small"
          inputProps={{ min: 6, max: 24, step: 1 }}
          value={fontSize}
          onChange={(e) => setFontSize(parseInt(e.target.value, 10) || 11)}
        />
      </FormControl>
    </Box>
  );

  return (
    <>
      {renderControls()}
      <VegaDataPlot spec={spec} projectAbbrev={projectAbbrev} />
    </>
  );
}

export default BarChart;
