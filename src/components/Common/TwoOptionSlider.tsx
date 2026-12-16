import { ToggleButton, ToggleButtonGroup } from '@mui/material';
import { Theme } from '../../assets/themes/theme';

interface ToggleOption<T> {
  value: T;
  label: string;
}

interface TwoOptionToggleProps<T extends string | number> {
  options: readonly [ToggleOption<T>, ToggleOption<T>];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
}

export function TwoOptionToggle<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
}: TwoOptionToggleProps<T>) {
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      value={value}
      onChange={(_, newValue: T | null) => {
        if (newValue !== null) onChange(newValue);
      }}
      aria-label={ariaLabel}
    >
      {options.map((option) => (
        <ToggleButton
          key={option.value}
          value={option.value}
          sx={{
            textTransform: 'none',
            px: 1.5,
            py: 0.25,
            color: Theme.SecondaryDarkGrey,
            borderColor: Theme.SecondaryLightGrey,
            transition: 'background-color 200ms ease, color 200ms ease',
            '&:hover': {
              bgcolor: Theme.PrimaryGrey,
            },
            '&.Mui-selected, &.Mui-selected:hover': {
              bgcolor: Theme.SecondaryDarkGreen,
              color: Theme.PrimaryGrey,
            },
            '&.Mui-selected:hover': {
              bgcolor: Theme.SecondaryLightGreen,
            },
          }}
        >
          {option.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
