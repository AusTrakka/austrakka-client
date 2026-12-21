import { Box, FormControl, InputLabel, MenuItem, Select, TextField } from '@mui/material';
import { useEffect, useMemo, useState } from 'react';
import type { TopLevelSpec } from 'vega-lite';
import { selectProjectMetadataFields } from '../../../app/projectMetadataSlice';
import { useAppSelector } from '../../../app/store';
import { FieldTypes } from '../../../constants/fieldTypes';
import { defaultDiscreteColorScheme, PROJECT_COLOUR_SCHEME } from '../../../constants/schemes';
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
const preferredXAxisFields = ['Coverage'];

const defaultSpec: TopLevelSpec = {
  $schema: 'https://vega.github.io/schema/vega-lite/v5.json',
  description: 'A generic bar chart with selectable categorical axis.',
  data: { name: 'inputdata' },
  width: 'container',
  mark: { type: 'bar', tooltip: true },
  encoding: {
    x: {
      field: '', // must be replaced
      bin: true,
    },
    y: {
      aggregate: 'count',
    },
  },
};

function Histogram(props: PlotTypeProps) {
  const { customSpec, projectAbbrev, setPlotErrorMsg } = props;
  const [spec, setSpec] = useState<TopLevelSpec | null>(null);
  const { fields, fieldUniqueValues } = useAppSelector((state) =>
    selectProjectMetadataFields(state, projectAbbrev),
  );
  const [categoricalFields, setCategoricalFields] = useState<string[]>([]);
  const [numericFields, setNumericFields] = useState<string[]>([]);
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
    defaultDiscreteColorScheme,
  );
  const [binMode, setBinMode] = useStateFromSearchParamsForPrimitive<string>('binMode', 'auto');
  const [stepSize, setStepSize] = useStateFromSearchParamsForPrimitive<number>('stepSize', 1);
  const [fontSize, setFontSize] = useStateFromSearchParamsForPrimitive<number>('fontSize', 11);

  /// Project colour scheme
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
      const localNumericFields: ProjectViewField[] = fields.filter(
        (field) =>
          field.primitiveType === FieldTypes.INTEGER || field.primitiveType === FieldTypes.DECIMAL,
      );
      setNumericFields(localNumericFields.map((field) => field.columnName));
      const localCatFields = fields
        .filter(
          (field) =>
            field.canVisualise &&
            (field.primitiveType === FieldTypes.STRING || field.primitiveType === null),
        )
        .map((field) => field.columnName);
      setCategoricalFields(localCatFields);
      // Note we do not set a preferred starting colour field; starting value is None
      // Mandatory fields: one numeric field
      if (localNumericFields.length === 0) {
        setPlotErrorMsg('No numeric fields found in project, cannot render plot');
        return;
      }
      // If the URL does not specify a mandatory field, try to set the preferred field
      if (xAxisField === '') {
        setXAxisField(getStartingField(preferredXAxisFields, localNumericFields));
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
    const addBinningToSpec = (oldSpec: TopLevelSpec | null): TopLevelSpec | null => {
      if (oldSpec == null) return null;
      const newSpec: any = { ...oldSpec };
      if (binMode === 'auto') {
        newSpec.encoding.x.bin = true;
      } else if (binMode === 'fixed') {
        newSpec.encoding.x.bin = { step: stepSize };
      } else {
        // biome-ignore lint/suspicious/noConsole: historic
        console.error(`Unknown bin mode ${binMode}`);
      }
      return newSpec as TopLevelSpec;
    };

    setSpec(addBinningToSpec);
  }, [binMode, stepSize]);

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
          {numericFields.map((field) => (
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
          onChange={(e) => setColourField(e.target.value)}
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
          variant="standard"
          size="small"
          showProjectColoursOption={projectSchemeEnabled}
          projectColours={getProjectColourSwatches(fieldColours)}
        />
      )}
      <FormControl size="small" sx={{ marginX: 1, marginTop: 1 }}>
        <InputLabel id="binning-auto-select-label">Binning</InputLabel>
        <Select
          labelId="binning-auto-select-label"
          id="binning-auto-select"
          value={binMode}
          label="Binning"
          onChange={(e) => setBinMode(e.target.value)}
        >
          <MenuItem value="auto">Auto</MenuItem>
          <MenuItem value="fixed">Fixed</MenuItem>
        </Select>
      </FormControl>
      <FormControl size="small" sx={{ marginX: 1, marginTop: 1, width: 80 }}>
        <TextField
          disabled={binMode !== 'fixed'}
          sx={{ padding: 0 }}
          type="number"
          id="date-bin-size-select"
          label="Bin Size"
          size="small"
          inputProps={{ min: 1, step: 'any' }}
          value={stepSize}
          onChange={(e) => setStepSize(parseFloat(e.target.value))}
        />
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

export default Histogram;
