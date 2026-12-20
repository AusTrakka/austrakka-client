import { Theme } from '../../../assets/themes/theme';
import { tint } from '../../../utilities/colourUtils';

export const PROJECT_COLOUR_SCHEME = 'Project colour scheme';
export const NULL_COLOUR = Theme.PrimaryGrey500.toUpperCase();
export const NULL_COLOUR_KEY = 'nullValueColour';
export const PANEL_HEIGHT = 'min(450px, 60vh)';
export interface FieldDraft {
  nullValueColour?: string | null;
  validValuesColours: Record<number, string | null>; // keyed by validValueId
}
export type ColourDraft = Record<number, FieldDraft>; // keyed by projectFieldId

export const ColourStatus = {
  Assigned: 'Assigned',
  Draft: 'Draft',
  Automatic: 'Automatic',
  Default: 'Default',
} as const;

export type ColourStatusType = (typeof ColourStatus)[keyof typeof ColourStatus];

export interface ColourRow {
  validValueId: number | null; // null for the empty or missing value row
  value: string;
  colour: string | null;
  savedColour: string | null;
  status: ColourStatusType;
  isDefault: boolean;
}

export const STATUS_CHIP: Record<ColourStatusType, { label: string; bg: string; text: string }> = {
  [ColourStatus.Assigned]: {
    label: 'Assigned',
    bg: tint(Theme.SecondaryDarkGreen),
    text: Theme.SecondaryDarkGreen,
  },
  [ColourStatus.Draft]: {
    label: 'Draft',
    bg: tint(Theme.SecondaryBlue),
    text: Theme.SecondaryBlue,
  },
  [ColourStatus.Automatic]: {
    label: 'Unassigned, automatic colour',
    bg: tint(Theme.SecondaryOrange),
    text: Theme.SecondaryOrange,
  },
  [ColourStatus.Default]: {
    label: 'Default',
    bg: Theme.PrimaryGrey200,
    text: Theme.PrimaryGrey800,
  },
};
