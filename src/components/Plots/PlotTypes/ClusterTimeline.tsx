import { Box, FormControl, InputLabel, MenuItem, Select, TextField } from '@mui/material';
import { useEffect, useMemo, useState } from 'react';
import type { ColorScheme } from 'vega';
import type { TopLevelSpec } from 'vega-lite';
import { selectProjectMetadataFields } from '../../../app/projectMetadataSlice';
import { useAppSelector } from '../../../app/store';
import { FieldTypes } from '../../../constants/fieldTypes';
import { SAMPLE_ID_FIELD } from '../../../constants/metadataConsts';
import { defaultDiscreteColorScheme, PROJECT_COLOUR_SCHEME } from '../../../constants/schemes'; // both still used
import type { ProjectViewField } from '../../../types/dtos';
import type PlotTypeProps from '../../../types/plottypeprops.interface';
import { getDefaultScheme } from '../../../utilities/colourUtils';
import {
  buildVegaColourSpec,
  getStartingField,
  setFieldInSpec,
  setTimeAggregationInSpecToValue,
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
const preferredYAxisFields = [
  'cgMLST',
  'MLST',
  'ST',
  'Serotype',
  'SNP_cluster',
  'Lineage_family',
  'Jurisdiction',
];
const preferredDateFields = ['Date_coll'];

// The opacity to use for points when they are selected, or when all points are selected
// Should match the Vega-lite default for circle marks
const pointOpacity = 0.7;

const defaultTransforms = [
  {
    calculate: '(floor(random()*2)*2-1)*(pow(random(),1.5))',
    as: 'jitter',
  },
];

// Assumed fields here are Date_coll, Seq_ID(SAMPLE_ID_FIELD)
const defaultSpec: TopLevelSpec = {
  $schema: 'https://vega.github.io/schema/vega-lite/v5.json',
  description: 'Categorical faceted timeline diagram with jitter - e.g. cluster timeline',
  data: { name: 'inputdata' }, // for Vega-Lite an object, for Vega a list of objects
  transform: defaultTransforms,
  width: 'container',
  height: { step: 70 },
  mark: 'circle',
  encoding: {
    x: {
      field: 'Date_coll',
      type: 'temporal',
      axis: {
        grid: false,
        labelAngle: 0,
      },
    },
    y: {
      field: 'cgMLST',
      type: 'nominal',
      axis: { grid: true, tickBand: 'extent' },
    },
    yOffset: { field: 'jitter', type: 'quantitative' }, // Could control padding with eg scale: { range: [5,45] }
    color: {
      field: 'cgMLST',
      scale: { scheme: defaultDiscreteColorScheme as ColorScheme },
    },
    tooltip: { field: SAMPLE_ID_FIELD, type: 'nominal' },
  },
};

function ClusterTimeline(props: PlotTypeProps) {
  const { customSpec, projectAbbrev, setPlotErrorMsg } = props;
  const [spec, setSpec] = useState<TopLevelSpec | null>(null);
  const { fields, fieldUniqueValues } = useAppSelector((state) =>
    selectProjectMetadataFields(state, projectAbbrev),
  );
  // This represents psuedo-ordinal fields: categorical, and string fields with canVisualise=true
  const [categoricalFields, setCategoricalFields] = useState<string[]>([]);
  const [yAxisField, setYAxisField] = useStateFromSearchParamsForPrimitive<string>(
    'yAxisField',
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
  const [dateFields, setDateFields] = useState<string[]>([]);
  const [dateField, setDateField] = useStateFromSearchParamsForPrimitive<string>('xAxisField', '');
  const [axisLabelAngle, setAxisLabelAngle] = useStateFromSearchParamsForPrimitive<number>(
    'axisLabelAngle',
    0,
  );
  const [dateBinUnit, setDateBinUnit] = useStateFromSearchParamsForPrimitive<string>(
    'dateBinUnit',
    'yearmonthdate',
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

  // Get project's total fields and visualisable (psuedo-categorical) fields on load
  // biome-ignore lint/correctness/useExhaustiveDependencies: historic
  useEffect(() => {
    if (fields && fields.length > 0) {
      // Note this does not include numerical or date fields
      // For now this selection need only depend on canVisualise
      const localCatFields: ProjectViewField[] = fields.filter(
        (field) =>
          field.canVisualise &&
          (field.primitiveType === FieldTypes.STRING || field.primitiveType === null),
      );
      setCategoricalFields(localCatFields.map((field) => field.columnName));
      const localDateFields: ProjectViewField[] = fields.filter(
        (field) => field.primitiveType === FieldTypes.DATE,
      );
      setDateFields(localDateFields.map((field) => field.columnName));
      // Mandatory fields: one categorical field
      if (localCatFields.length === 0) {
        setPlotErrorMsg('No visualisable categorical fields found in project, cannot render plot');
        return;
      }
      // If the URL does not specify a mandatory field, try to set the preferred field
      if (yAxisField === '') setYAxisField(getStartingField(preferredYAxisFields, localCatFields));
      if (dateField === '') setDateField(getStartingField(preferredDateFields, localDateFields));
    }
  }, [fields, setPlotErrorMsg]);

  useEffect(() => {
    const addYAxisToSpec = (oldSpec: TopLevelSpec | null): TopLevelSpec | null =>
      setFieldInSpec(oldSpec, 'y', yAxisField);

    if (yAxisField.length > 0) {
      setSpec(addYAxisToSpec);
    }
  }, [yAxisField]);

  useEffect(() => {
    if (!fieldUniqueValues || !ready) return;
    setSpec((oldSpec) =>
      buildVegaColourSpec(oldSpec, {
        colourField,
        uniqueValues: fieldUniqueValues[colourField] ?? [],
        selectedScheme: effectiveScheme,
        fieldColours,
        opacity: pointOpacity,
      }),
    );
  }, [colourField, effectiveScheme, fieldUniqueValues, ready, fieldColours]);

  useEffect(() => {
    const addDateFieldToSpec = (oldSpec: TopLevelSpec | null): TopLevelSpec | null =>
      setFieldInSpec(oldSpec, 'x', dateField);

    if (dateField.length > 0) {
      setSpec(addDateFieldToSpec);
    }
  }, [dateField]);

  useEffect(() => {
    const setDateBinningInSpec = (oldSpec: TopLevelSpec | null): TopLevelSpec | null => {
      if (oldSpec === null) return null;
      const newSpec: any = { ...oldSpec };
      newSpec.encoding = { ...(oldSpec as any).encoding };
      newSpec.encoding.x = { ...(oldSpec as any).encoding.x };

      if (dateBinUnit === 'none') {
        delete newSpec.encoding.x.timeUnit;
      } else {
        newSpec.encoding.x.timeUnit = { unit: dateBinUnit, step: 1 };
      }

      return newSpec as TopLevelSpec;
    };

    setSpec(setDateBinningInSpec);
  }, [dateBinUnit]);

  useEffect(() => {
    const groupFields: string[] = [];
    if (yAxisField !== 'none') {
      groupFields.push(yAxisField);
    }
    if (colourField !== 'none' && colourField !== yAxisField) {
      groupFields.push(colourField);
    }

    const addTimeAggregationToSpec = (oldSpec: TopLevelSpec | null): TopLevelSpec | null =>
      setTimeAggregationInSpecToValue(
        oldSpec,
        dateBinUnit,
        dateField,
        groupFields,
        defaultTransforms,
      );

    setSpec(addTimeAggregationToSpec);
  }, [dateBinUnit, yAxisField, colourField, dateField]);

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
        <InputLabel id="y-axis-select-label">Y-Axis</InputLabel>
        <Select
          labelId="y-axis-select-label"
          id="y-axis-select"
          value={yAxisField}
          label="Y-Axis"
          onChange={(e) => setYAxisField(e.target.value)}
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
            <MenuItem key="none" value="none">
              None
            </MenuItem>,
            <MenuItem key="yearmonthdate" value="yearmonthdate">
              Day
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

export default ClusterTimeline;
