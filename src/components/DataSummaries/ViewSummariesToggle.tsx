import PivotTableChartIcon from '@mui/icons-material/PivotTableChart';
import TableChartIcon from '@mui/icons-material/TableChart';
import { Button, ButtonGroup, Typography } from '@mui/material';
import { Theme } from '../../assets/themes/theme';
import { TableType } from '../ProjectOverview/ProjectSamplesTable';

type ViewSummariesToggleProps = {
  activeTable: TableType;
  setActiveTable: (table: TableType) => void;
};

const options = [
  { type: TableType.RawMetadata, label: 'Raw metadata', icon: <TableChartIcon /> },
  { type: TableType.SummaryMetadata, label: 'Summary table', icon: <PivotTableChartIcon /> },
];

function ViewSummariesToggle(props: ViewSummariesToggleProps) {
  const { activeTable, setActiveTable } = props;

  return (
    <ButtonGroup
      variant="contained"
      disableElevation
      aria-label="Table view"
      sx={{ borderRadius: 6 }}
    >
      {options.map(({ type, label, icon }) => {
        const isSelected = activeTable === type;

        return (
          <Button
            key={type}
            startIcon={icon}
            aria-pressed={isSelected}
            onClick={() => setActiveTable(type)}
            sx={{
              textTransform: 'none',
              px: 2,
              fontWeight: 600, // same weight as "Configure table", on both buttons
              border: 'none',
              transition: 'background-color 0.15s ease, color 0.15s ease',

              backgroundColor: isSelected ? Theme.SecondaryMain700 : Theme.PrimaryGrey200,
              color: isSelected ? 'white' : Theme.PrimaryGrey800,

              '&:hover': {
                backgroundColor: isSelected ? Theme.SecondaryMain900 : Theme.PrimaryGrey300,
              },

              '&:not(:last-of-type)': { borderRight: 'none' },
              '&:first-of-type': { borderTopLeftRadius: 4, borderBottomLeftRadius: 4 },
              '&:last-of-type': { borderTopRightRadius: 4, borderBottomRightRadius: 4 },
            }}
          >
            <Typography variant="button" sx={{ textTransform: 'none' }}>
              {label}
            </Typography>
          </Button>
        );
      })}
    </ButtonGroup>
  );
}

export default ViewSummariesToggle;
