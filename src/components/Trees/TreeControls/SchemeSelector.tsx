import { InputLabel, ListSubheader, MenuItem, Stack, Tooltip } from '@mui/material';
import FormControl from '@mui/material/FormControl';
import Select, { type SelectChangeEvent } from '@mui/material/Select';
import Typography from '@mui/material/Typography';
import {
  ColorSchemeNames,
  cyclical,
  defaultDiscreteColorScheme,
  discreteColorSchemes,
  diverging,
  PROJECT_COLOUR_SCHEME,
  sequential,
} from '../../../constants/schemes';
import { generateColorSchemeThumbnail } from '../../../utilities/colourUtils';

interface SelectorProps {
  onColourChange: (value: string) => void;
  selectedScheme: string | null | undefined;
  size?: 'small' | 'medium';
  variant?: 'standard' | 'outlined' | 'filled';
  showProjectColoursOption?: boolean; // Whether to include the project colour scheme option in the selector
  projectColours?: string[];
}

const swatches = (colours: string[]) =>
  [...new Set(colours)].slice(0, 5).map((colour) => (
    <div
      key={colour}
      style={{
        backgroundColor: colour,
        width: '20px',
        height: '20px',
        border: '1px solid var(--primary-grey-300)',
      }}
    />
  ));

export default function ColorSchemeSelector({
  onColourChange,
  selectedScheme,
  size,
  variant,
  showProjectColoursOption,
  projectColours,
}: SelectorProps) {
  const handleSchemeChange = (event: SelectChangeEvent<string>) => {
    onColourChange(event.target.value);
  };
  const generateThumbnailWithTooltip = (
    colorScheme: string[],
    schemeName: string,
    showName: boolean,
  ) => (
    <Tooltip title={schemeName} arrow>
      <Stack direction="row" spacing={1}>
        {swatches(colorScheme)}
        {showName && (
          <Typography variant="caption">
            {ColorSchemeNames[schemeName as keyof typeof ColorSchemeNames]}
          </Typography>
        )}
      </Stack>
    </Tooltip>
  );

  const projectThumbnail = (showName: boolean) =>
    projectColours && projectColours.length > 0 ? (
      <Tooltip title="Project colours" arrow>
        <Stack direction="row" spacing={1} alignItems="center">
          {swatches(projectColours)}
          {showName && <Typography variant="caption">Project colours</Typography>}
        </Stack>
      </Tooltip>
    ) : (
      <Typography variant="body2">Project colours</Typography>
    );

  const currentValue =
    selectedScheme === PROJECT_COLOUR_SCHEME && !showProjectColoursOption
      ? defaultDiscreteColorScheme
      : (selectedScheme ?? defaultDiscreteColorScheme);

  return (
    <FormControl variant={variant} size={size} sx={{ marginX: 1, marginY: 1, minWidth: 180 }}>
      {variant === 'outlined' ? (
        <InputLabel id="colour-field-select-label">Color Scheme</InputLabel>
      ) : (
        <Typography variant="caption">Color Scheme</Typography>
      )}
      <Select
        labelId="tree-select-colour-scheme"
        id="tree-colour-scheme"
        label={variant === 'outlined' ? 'Color Scheme' : undefined}
        defaultValue={defaultDiscreteColorScheme}
        value={currentValue}
        onChange={handleSchemeChange}
        style={{ width: '180px' }}
        renderValue={(value: string) =>
          value === PROJECT_COLOUR_SCHEME
            ? projectThumbnail(false)
            : generateThumbnailWithTooltip(generateColorSchemeThumbnail(value), value, false)
        }
      >
        {showProjectColoursOption && (
          <MenuItem value={PROJECT_COLOUR_SCHEME}>{projectThumbnail(true)}</MenuItem>
        )}
        <ListSubheader>Discrete</ListSubheader>
        {Object.keys(discreteColorSchemes).map((schemeName) => (
          <MenuItem key={schemeName} value={schemeName}>
            {generateThumbnailWithTooltip(
              generateColorSchemeThumbnail(schemeName),
              schemeName,
              true,
            )}
          </MenuItem>
        ))}

        <ListSubheader>Diverging</ListSubheader>
        {Object.keys(diverging).map((schemeName) => (
          <MenuItem key={schemeName} value={schemeName}>
            {generateThumbnailWithTooltip(
              generateColorSchemeThumbnail(schemeName),
              schemeName,
              true,
            )}
          </MenuItem>
        ))}
        <ListSubheader>Sequential</ListSubheader>
        {Object.keys(sequential).map((schemeName) => (
          <MenuItem key={schemeName} value={schemeName}>
            {generateThumbnailWithTooltip(
              generateColorSchemeThumbnail(schemeName),
              schemeName,
              true,
            )}
          </MenuItem>
        ))}
        <ListSubheader>Cyclical</ListSubheader>
        {Object.keys(cyclical).map((schemeName) => (
          <MenuItem key={schemeName} value={schemeName}>
            {generateThumbnailWithTooltip(
              generateColorSchemeThumbnail(schemeName),
              schemeName,
              true,
            )}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}

ColorSchemeSelector.defaultProps = {
  size: 'medium',
  variant: 'standard',
};
