import { Box, FormControl, InputLabel, MenuItem, Select, TextField } from '@mui/material';
import { useEffect, useMemo, useState } from 'react';
import type { TopLevelSpec } from 'vega-lite';
import {
  type ProjectMetadataState,
  selectProjectMetadata,
  selectProjectMetadataFields,
} from '../../../app/projectMetadataSlice';
import { useAppSelector } from '../../../app/store';
import { FieldTypes } from '../../../constants/fieldTypes';
import { hasCompleteData } from '../../../constants/metadataLoadingState';
import { PROJECT_COLOUR_SCHEME } from '../../../constants/schemes';
import type { ProjectViewField } from '../../../types/dtos';
import type PlotTypeProps from '../../../types/plottypeprops.interface';
import type { Sample } from '../../../types/sample.interface';
import { getDefaultScheme } from '../../../utilities/colourUtils';
import {
  buildVegaColourSpec,
  getStartingField,
  selectGoodTimeBinUnit,
  setAxisResolutionInSpecToValue,
  setFieldInSpec,
  setRowInSpecToValue,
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
const preferredDateFields = ['Date_coll'];

const defaultSpec: TopLevelSpec = {
  $schema: 'https://vega.github.io/schema/vega-lite/v5.json',
  description: 'A bar chart with samples binned by date (epi curve).',
  data: { name: 'inputdata' },
  width: 'container',
  mark: { type: 'bar', tooltip: true },
  encoding: {
    x: {
      timeUnit: {
        unit: 'yearmonthdate',
        step: 1,
      },
      field: 'Date_coll',
      type: 'temporal',
      axis: { labelAngle: 0 },
    },
    y: {
      aggregate: 'count',
      stack: 'zero',
    },
  },
  resolve: {
    // used when a row facet is applied
    scale: {
      x: 'shared',
      y: 'shared',
    },
  },
};

function EpiCurve(props: PlotTypeProps) {
  const { customSpec, projectAbbrev, setPlotErrorMsg } = props;
  const [spec, setSpec] = useState<TopLevelSpec | null>(null);
  const { fields, fieldUniqueValues } = useAppSelector((state) =>
    selectProjectMetadataFields(state, projectAbbrev),
  );
  // This plot also accesses the data itself, to determine an initial date binning
  const data: ProjectMetadataState | null = useAppSelector((state) =>
    selectProjectMetadata(state, projectAbbrev),
  );
  const [dateFields, setDateFields] = useState<string[]>([]);
  const [categoricalFields, setCategoricalFields] = useState<string[]>([]);
  const [dateField, setDateField] = useStateFromSearchParamsForPrimitive<string>('dateField', '');
  const [dateBinUnit, setDateBinUnit] = useStateFromSearchParamsForPrimitive<string>(
    'dateBinUnit',
    '',
  );
  const [dateBinStep, setDateBinStep] = useStateFromSearchParamsForPrimitive<number>(
    'dateBinStep',
    1,
  );
  const [colourField, setColourField] = useStateFromSearchParamsForPrimitive<string>(
    'colourField',
    'none',
  );
  const [colourScheme, setColourScheme] = useStateFromSearchParamsForPrimitive<string>(
    'colourScheme',
    '',
  );
  const [rowField, setRowField] = useStateFromSearchParamsForPrimitive<string>('rowField', 'none');
  const [facetYAxisMode, setFacetYAxisMode] = useStateFromSearchParamsForPrimitive<string>(
    'facetYAxisMode',
    'shared',
  );
  const [facetXAxisMode, setFacetXAxisMode] = useStateFromSearchParamsForPrimitive<string>(
    'facetXAxisMode',
    'shared',
  );
  const [axisLabelAngle, setAxisLabelAngle] = useStateFromSearchParamsForPrimitive<number>(
    'axisLabelAngle',
    0,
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
      // Similarly starting value for row facet is None
      const localDateFields: ProjectViewField[] = fields.filter(
        (field) => field.primitiveType === FieldTypes.DATE,
      );
      setDateFields(localDateFields.map((field) => field.columnName));
      // Mandatory fields: one date field
      if (localDateFields.length === 0) {
        setPlotErrorMsg('No date fields found in project, cannot render plot');
        return;
      }
      // If the URL does not specify a mandatory field, try to set the preferred field
      if (dateField === '') {
        setDateField(getStartingField(preferredDateFields, localDateFields));
      }
    }
  }, [fields, setPlotErrorMsg]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: historic
  useEffect(() => {
    if (
      dateBinUnit === '' &&
      dateField !== '' &&
      hasCompleteData(data?.loadingState) &&
      data!.fields!.some((field) => field.columnName === dateField)
    ) {
      // dateBinUnit is not set; try to pick a good value
      // should only occur on first load, otherwise dateBinUnit will already be set
      const bin = selectGoodTimeBinUnit(data!.metadata!.map((row: Sample) => row[dateField]));
      setDateBinUnit(bin.unit!);
      setDateBinStep(bin.step!);
    }
    // Do not want to trigger on dateBinUnit; relevant data changes are covered by loadingState
  }, [data?.loadingState, dateField, setDateBinUnit, setDateBinStep]);

  useEffect(() => {
    const addDateFieldToSpec = (oldSpec: TopLevelSpec | null): TopLevelSpec | null =>
      setFieldInSpec(oldSpec, 'x', dateField);

    if (dateField.length > 0) {
      setSpec(addDateFieldToSpec);
    }
  }, [dateField]);

  useEffect(() => {
    const setAxisLabelAngleInSpec = (oldSpec: TopLevelSpec | null): TopLevelSpec | null => {
      if (oldSpec === null) return null;
      const newSpec: any = { ...oldSpec };
      newSpec.encoding = { ...(oldSpec as any).encoding };
      newSpec.encoding.x = { ...(oldSpec as any).encoding.x };
      newSpec.encoding.x.axis = { ...(oldSpec as any).encoding.x.axis, labelAngle: axisLabelAngle };

      return newSpec as TopLevelSpec;
    };

    setSpec(setAxisLabelAngleInSpec);
  }, [axisLabelAngle]);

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
    const setRowInSpec = (oldSpec: TopLevelSpec | null): TopLevelSpec | null =>
      setRowInSpecToValue(oldSpec, rowField);

    setSpec(setRowInSpec);
  }, [rowField]);

  useEffect(() => {
    const setFacetYAxisModeInSpec = (oldSpec: TopLevelSpec | null): TopLevelSpec | null =>
      setAxisResolutionInSpecToValue(oldSpec, 'y', facetYAxisMode);

    setSpec(setFacetYAxisModeInSpec);
  }, [facetYAxisMode]);

  useEffect(() => {
    const setFacetXAxisModeInSpec = (oldSpec: TopLevelSpec | null): TopLevelSpec | null =>
      setAxisResolutionInSpecToValue(oldSpec, 'x', facetXAxisMode);

    setSpec(setFacetXAxisModeInSpec);
  }, [facetXAxisMode]);

  useEffect(() => {
    const setDateBinningInSpec = (oldSpec: TopLevelSpec | null): TopLevelSpec | null => {
      if (oldSpec === null) return null;
      const newSpec: any = { ...oldSpec };
      newSpec.encoding = { ...(oldSpec as any).encoding };
      newSpec.encoding.x = { ...(oldSpec as any).encoding.x };
      newSpec.encoding.x.timeUnit = { unit: dateBinUnit, step: dateBinStep };

      return newSpec as TopLevelSpec;
    };

    // Restriction of step to numbers >= 1 appears to be handled by control
    setSpec(setDateBinningInSpec);
  }, [dateBinStep, dateBinUnit]);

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
      <FormControl size="small" sx={{ marginX: 1, marginTop: 1, width: 80 }}>
        <TextField
          sx={{ padding: 0 }}
          type="number"
          id="date-bin-size-select"
          label="Bin Size"
          size="small"
          inputProps={{ min: 1 }}
          value={dateBinStep}
          onChange={(e) => setDateBinStep(parseInt(e.target.value, 10) || 1)}
        />
      </FormControl>
      <FormControl size="small" sx={{ marginX: 1, marginTop: 1 }}>
        <InputLabel id="date-bin-unit-select-label">Bin Unit</InputLabel>
        <Select
          labelId="date-bin-unit-select-label"
          id="date-bin-unit-select"
          label="Bin Unit"
          value={dateBinUnit}
          onChange={(e) => {
            setDateBinUnit(e.target.value);
          }}
        >
          {[
            <MenuItem key="yearmonthdate" value="yearmonthdate">
              Day (date)
            </MenuItem>,
            <MenuItem key="yeardayofyear" value="yeardayofyear">
              Day (of year)
            </MenuItem>,
            <MenuItem key="yearweek" value="yearweek">
              Week
            </MenuItem>,
            <MenuItem key="yearmonth" value="yearmonth">
              Month
            </MenuItem>,
            <MenuItem key="year" value="year">
              Year
            </MenuItem>,
          ]}
        </Select>
      </FormControl>
      <FormControl size="small" sx={{ marginX: 1, marginTop: 1 }}>
        <InputLabel id="date-field-select-label">X-Axis Date Field</InputLabel>
        <Select
          labelId="date-field-select-label"
          id="date-field-select"
          value={dateField}
          label="X-Axis Date Field"
          onChange={(e) => setDateField(e.target.value)}
        >
          {dateFields.map((field) => (
            <MenuItem key={field} value={field}>
              {field}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      <FormControl size="small" sx={{ marginX: 1, marginTop: 1, width: 80 }}>
        <TextField
          sx={{ padding: 0 }}
          type="number"
          id="axis-angle-select"
          label="Axis angle"
          size="small"
          inputProps={{ min: -90, max: 90, step: 45 }}
          value={axisLabelAngle}
          onChange={(e) => setAxisLabelAngle(parseInt(e.target.value, 10) || 0)}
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
          variant="outlined"
          size="small"
          showProjectColoursOption={projectSchemeEnabled}
          projectColours={getProjectColourSwatches(fieldColours)}
        />
      )}
      <FormControl size="small" sx={{ marginX: 1, marginTop: 1 }}>
        <InputLabel id="stack-type-select-label">Chart type</InputLabel>
        <Select
          labelId="stack-type-select-label"
          id="stack-type-select"
          value={stackType}
          label="Chart type"
          onChange={(e) => setStackType(e.target.value)}
        >
          <MenuItem value="zero">Stacked</MenuItem>
          <MenuItem value="normalize">Proportional</MenuItem>
        </Select>
      </FormControl>
      <FormControl size="small" sx={{ marginX: 1, marginTop: 1 }}>
        <InputLabel id="row-facet-select-label">Row facet</InputLabel>
        <Select
          labelId="row-facet-select-label"
          id="row-facet-select"
          value={rowField}
          label="Row facet"
          onChange={(e) => setRowField(e.target.value)}
        >
          <MenuItem value="none">None</MenuItem>
          {categoricalFields.map((field) => (
            <MenuItem key={field} value={field}>
              {field}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      <FormControl size="small" sx={{ marginX: 1, marginTop: 1, width: '9em' }}>
        <InputLabel id="facet-y-axis-select-label">Facet Y-Axes</InputLabel>
        <Select
          labelId="facet-y-axis-select-label"
          id="facet-y-axis-select"
          value={facetYAxisMode}
          label="Facet Y-Axes"
          onChange={(e) => setFacetYAxisMode(e.target.value)}
        >
          <MenuItem value="shared">Shared</MenuItem>
          <MenuItem value="independent">Independent</MenuItem>
        </Select>
      </FormControl>
      <FormControl size="small" sx={{ marginX: 1, marginTop: 1, width: '9em' }}>
        <InputLabel id="facet-x-axis-select-label">Facet X-Axes</InputLabel>
        <Select
          labelId="facet-x-axis-select-label"
          id="facet-x-axis-select"
          value={facetXAxisMode}
          label="Facet X-Axes"
          onChange={(e) => setFacetXAxisMode(e.target.value)}
        >
          <MenuItem value="shared">Shared</MenuItem>
          <MenuItem value="independent">Independent</MenuItem>
        </Select>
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

export default EpiCurve;
