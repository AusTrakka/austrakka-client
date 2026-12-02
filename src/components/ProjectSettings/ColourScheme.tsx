import { type AlertColor, Chip, List, ListItemButton, Switch, TextField } from '@mui/material';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { useEffect, useMemo, useState } from 'react';
import { useApi } from '../../app/ApiContext';
import { fetchColourScheme, selectProjectColourScheme } from '../../app/projectMetadataSlice';
import { useAppDispatch, useAppSelector } from '../../app/store';
import { Theme } from '../../assets/themes/theme';
import { ResponseType } from '../../constants/responseType';
import type { Project, ProjectFieldColours, ProjectFieldColoursPatch } from '../../types/dtos';
import { normaliseHex } from '../../utilities/colourUtils';
import { putProjectDetails, updateProjectColourScheme } from '../../utilities/resourceUtils';
import { InfoPopover } from '../Common/InfoPopover';
import SearchInput from '../TableComponents/SearchInput';
import sortIcon from '../TableComponents/SortIcon';
import EditButtons from '../Users/EditButtons';
import { toProjectPut } from './projectMeta';
import { useDraftState } from './useDraftState';

const NULL_COLOUR = Theme.PrimaryGrey500.toUpperCase();
const PANEL_HEIGHT = 'min(400px, 60vh)';
interface FieldDraft {
  nullValueColour?: string | null;
  validValuesColours: Record<number, string | null>; // keyed by validValueId
}
type ColourDraft = Record<number, FieldDraft>; // keyed by projectFieldId

const buildPayload = (draft: ColourDraft): ProjectFieldColoursPatch[] =>
  Object.entries(draft).map(([fieldId, fieldDraft]) => ({
    projectFieldId: Number(fieldId),
    ...('nullValueColour' in fieldDraft && { nullValueColour: fieldDraft.nullValueColour }),
    validValuesColours: Object.entries(fieldDraft.validValuesColours).map(([valueId, colour]) => ({
      validValueId: Number(valueId),
      colour,
    })),
  }));

const ColourStatus = {
  Assigned: 'Assigned',
  Draft: 'Draft',
  Automatic: 'Automatic',
  Default: 'Default',
} as const;
type ColourStatus = (typeof ColourStatus)[keyof typeof ColourStatus];

const STATUS_CHIP: Record<ColourStatus, { label: string; bg: string; text: string }> = {
  [ColourStatus.Assigned]: { label: 'Assigned', bg: '#dcf2e3', text: Theme.SecondaryDarkGreen },
  [ColourStatus.Draft]: { label: 'Draft', bg: '#dbeafe', text: Theme.SecondaryBlue },
  [ColourStatus.Automatic]: {
    label: 'Unassigned, automatic colour',
    bg: '#fde8cf',
    text: Theme.SecondaryOrange,
  },
  [ColourStatus.Default]: {
    label: 'Default',
    bg: Theme.PrimaryGrey200,
    text: Theme.PrimaryGrey800,
  },
};

interface ColourSchemeProps {
  projectAbbrev: string | undefined;
  project: Project | null;
  editable: boolean;
  onSaved: () => Promise<void>;
  onSaveResult: (severity: AlertColor, message: string) => void;
}

// Colour renderer with picker
interface ColourBoxProps {
  colour?: string | null;
  onChange?: (colour: string) => void;
  size?: number;
}

function ColourBox({ colour, onChange, size = 24 }: ColourBoxProps) {
  const hasColour = Boolean(colour);

  return (
    <Box
      title={hasColour ? colour! : 'No colour'}
      sx={{
        position: 'relative',
        width: size,
        height: size,
        backgroundColor: hasColour ? colour : 'transparent',
        border: hasColour
          ? `1px solid ${Theme.PrimaryGrey200}`
          : `1px dashed ${Theme.PrimaryGrey500}`,
        borderRadius: '4px',
        overflow: 'hidden',
        cursor: onChange ? 'pointer' : 'default',
      }}
    >
      {onChange && (
        <input
          type="color"
          value={colour || 'black'}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            opacity: 0,
            cursor: 'pointer',
          }}
        />
      )}
    </Box>
  );
}

const sameColour = (a?: string | null, b?: string | null) =>
  (a ?? null)?.toLowerCase() === (b ?? null)?.toLowerCase();

function ColourScheme(props: ColourSchemeProps) {
  const { projectAbbrev, project, editable, onSaved, onSaveResult } = props;
  const { token } = useApi();
  const dispatch = useAppDispatch();

  const colourScheme = useAppSelector((s) => selectProjectColourScheme(s, projectAbbrev));
  const colourSchemeLoaded = colourScheme !== null;

  const savedSchemeOn = project?.useCustomColourScheme ?? false;
  const [schemeOn, setSchemeOn] = useState(savedSchemeOn);

  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedFieldScheme, setSelectedFieldScheme] = useState<ProjectFieldColours | null>(null);
  const { draft, setDraft, isDirty } = useDraftState<ColourDraft>({});

  const schemeSwitchChanged = schemeOn !== savedSchemeOn;
  const hasPendingChanges = isDirty || schemeSwitchChanged;

  const [fieldSearch, setFieldSearch] = useState('');
  const [valueSearch, setValueSearch] = useState('');

  const countAssigned = (f: ProjectFieldColours) =>
    f.validValuesColours.filter((v) => v.colour).length;

  const visibleFields = (colourScheme ?? []).filter((f) =>
    f.fieldName.toLowerCase().includes(fieldSearch.trim().toLowerCase()),
  );

  useEffect(() => {
    if (project && !isEditing) setSchemeOn(project.useCustomColourScheme);
  }, [project?.useCustomColourScheme, isEditing, project]);

  useEffect(() => {
    setSelectedFieldScheme(
      (prev) =>
        colourScheme?.find((f) => f.projectFieldId === prev?.projectFieldId) ??
        colourScheme?.[0] ??
        null,
    );
  }, [colourScheme]);

  useEffect(() => {
    if (projectAbbrev) {
      dispatch(fetchColourScheme({ projectAbbrev, token }));
    }
  }, [dispatch, projectAbbrev, token]);

  const handleSave = async () => {
    if (!projectAbbrev) {
      onSaveResult('error', 'Project abbreviation could not be found.');
      return;
    }

    setIsSaving(true);
    try {
      let coloursSaved = false;

      // 1. Colours
      if (isDirty) {
        const response = await updateProjectColourScheme(
          projectAbbrev,
          { projectFieldColours: buildPayload(draft) },
          token,
        );
        if (response.status !== ResponseType.Success) {
          onSaveResult('error', response.message);
          return; // nothing saved, keep the draft
        }
        coloursSaved = true;
        // Await the refetch before clearing the draft so the table never shows old colours without it
        await dispatch(fetchColourScheme({ projectAbbrev, token }));
        setDraft({});
      }

      // 2. On/off switch
      if (schemeSwitchChanged) {
        if (!project) {
          onSaveResult('error', 'Project details are not loaded.');
          return;
        }
        const response = await putProjectDetails(
          projectAbbrev,
          { ...toProjectPut(project), useCustomColourScheme: schemeOn },
          token,
        );
        if (response.status !== ResponseType.Success) {
          onSaveResult(
            'error',
            coloursSaved
              ? `Colours saved, but the scheme couldn't be turned ${schemeOn ? 'on' : 'off'}: ${response.message}`
              : response.message,
          );
          return; // stay in edit mode, switch is still pending
        }
        await onSaved(); // refresh the project before leaving edit mode
      }

      setIsEditing(false);
      onSaveResult('success', 'Colour scheme saved.');
    } catch (err) {
      onSaveResult('error', err instanceof Error ? err.message : 'Failed to save colour scheme.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
    setDraft({});
    setSchemeOn(savedSchemeOn);
  };

  const rows = useMemo(() => {
    const field = selectedFieldScheme;
    if (!field) return [];

    const q = valueSearch.trim().toLowerCase();
    const fd = draft[field.projectFieldId];

    const valueRows = field.validValuesColours
      .filter((row) => !q || row.value.toLowerCase().includes(q))
      .map((row) => {
        const isDraft =
          fd?.validValuesColours !== undefined && row.validValueId in fd.validValuesColours;
        const current = isDraft ? fd.validValuesColours[row.validValueId] : row.colour;

        let status: ColourStatus = ColourStatus.Automatic;
        if (isDraft) {
          status = ColourStatus.Draft;
        } else if (row.colour) {
          status = ColourStatus.Assigned;
        }

        return {
          ...row,
          colour: current ?? null,
          savedColour: row.colour ?? null, // needed to compare on change
          status,
          isDefault: false,
        };
      });

    // Pinned row: this field's null colour
    const nullIsDraft = fd !== undefined && 'nullValueColour' in fd;
    const nullCurrent = (nullIsDraft ? fd.nullValueColour : field.nullValueColour) ?? null;

    let nullStatus: ColourStatus = ColourStatus.Default;
    if (nullIsDraft) {
      nullStatus = ColourStatus.Draft;
    } else if (nullCurrent) {
      nullStatus = ColourStatus.Assigned;
    }

    const defaultRow = {
      validValueId: null,
      value: 'Empty / missing value',
      colour: nullCurrent,
      savedColour: field.nullValueColour ?? null,
      status: nullStatus,
      isDefault: true,
    };

    return [...valueRows, defaultRow];
  }, [selectedFieldScheme, draft, valueSearch]);

  // New stuff
  const updateFieldDraft = (fieldId: number, update: (fd: FieldDraft) => FieldDraft) => {
    setDraft((prev) => {
      const next = update(prev[fieldId] ?? { validValuesColours: {} });
      const isEmpty =
        !('nullValueColour' in next) && Object.keys(next.validValuesColours).length === 0;
      const copy = { ...prev };
      if (isEmpty) delete copy[fieldId];
      else copy[fieldId] = next;
      return copy;
    });
  };

  const handleValueColourChange = (
    field: ProjectFieldColours,
    validValueId: number,
    savedColour: string | null,
    colour: string | null,
  ) => {
    updateFieldDraft(field.projectFieldId, (fd) => {
      const values = { ...fd.validValuesColours };
      if (sameColour(colour, savedColour)) delete values[validValueId];
      else values[validValueId] = colour;
      return { ...fd, validValuesColours: values };
    });
  };

  const handleNullColourChange = (field: ProjectFieldColours, colour: string | null) => {
    // Picking the default grey is the same as having no custom colour
    const value = sameColour(colour, NULL_COLOUR) ? null : colour;
    updateFieldDraft(field.projectFieldId, (fieldDraft) => {
      const next = { ...fieldDraft };
      if (sameColour(value, field.nullValueColour)) delete next.nullValueColour;
      else next.nullValueColour = value;
      return next;
    });
  };

  const renderColourCell = (
    colour: string | null | undefined,
    setColour: (c: string | null) => void,
    allowClear: boolean,
    resetColour?: string,
  ) => {
    const commit = (input: HTMLInputElement | HTMLTextAreaElement) => {
      const text = input.value.trim();

      // Empty input: clear the colour, or revert if clearing isn't allowed
      // Treat empty input or just "#" as clearing the colour
      if (text === '' || text === '#') {
        if (allowClear) {
          if (colour) setColour(null);
          else input.value = resetColour ?? '';
        } else {
          setColour(null); // drops the draft, or drafts null if a custom colour was saved
          input.value = resetColour ?? ''; // the TextField key won't change if it was already the default
        }
        return;
      }

      const hex = normaliseHex(text);

      // Invalid hex: revert to the current colour
      if (!hex) {
        input.value = colour ?? '';
        return;
      }

      // Valid and different: apply it
      if (!sameColour(hex, colour)) {
        setColour(hex);
        return;
      }

      // Valid but the same colour: just tidy the formatting (e.g. "fff" -> "#ffffff")
      input.value = hex;
    };

    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <ColourBox colour={colour} onChange={isEditing ? setColour : undefined} />
        {isEditing ? (
          <TextField
            key={colour ?? 'none'}
            variant="standard"
            size="small"
            placeholder="#HEX"
            defaultValue={colour ?? ''}
            onBlur={(e) => {
              commit(e.target);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit(e.target as HTMLInputElement);
            }}
            onPaste={(e) => {
              const hex = normaliseHex(e.clipboardData.getData('text'));
              if (hex) {
                e.preventDefault();
                setColour(hex);
              }
            }}
            slotProps={{ htmlInput: { maxLength: 7, spellCheck: false } }}
            sx={{ width: 110 }}
          />
        ) : (
          <Typography
            variant="body2"
            color={colour ? Theme.PrimaryGrey900 : Theme.PrimaryGrey600}
            sx={{ width: 110 }}
          >
            {colour ? colour.toUpperCase() : 'Not assigned'}
          </Typography>
        )}
      </Box>
    );
  };
  //

  return (
    <Paper elevation={1} sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Box sx={{ display: 'flex', flexDirection: 'row', gap: 1 }}>
          <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold' }}>
            Colour Scheme
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
            {isEditing && (
              <Switch
                checked={schemeOn}
                color={schemeOn ? 'success' : 'default'}
                disabled={!isEditing}
                onChange={(e) => setSchemeOn(e.target.checked)}
              />
            )}
            <Chip
              size="small"
              label={schemeOn ? 'Colour scheme on' : 'Colour scheme off'}
              sx={
                schemeOn
                  ? { backgroundColor: Theme.SecondaryLightGreen, color: 'white' }
                  : { backgroundColor: Theme.PrimaryGrey200, color: 'black' }
              }
            />
          </Box>
        </Box>
        <EditButtons
          editing={isEditing}
          setEditing={setIsEditing}
          onSave={handleSave}
          onCancel={handleCancel}
          hasPendingChanges={hasPendingChanges}
          canSee={() => editable}
          onSaveLoading={isSaving}
        />
      </Box>
      <Typography variant="body2">
        Custom project colour schemes are applied in every view by default, including the dashboard,
        plots, maps and trees. Only project admins can turn this on or off.
      </Typography>

      {schemeOn && selectedFieldScheme?.fieldName && (
        <Box
          sx={{
            display: 'flex',
            flexDirection: { xs: 'column', md: 'row' },
            alignItems: 'stretch',
            gap: 3,
            paddingTop: 2,
            height: { md: PANEL_HEIGHT },
          }}
        >
          <Box
            sx={{
              width: { xs: '100%', md: 300 },
              flexShrink: 0,
              p: 2,
              backgroundColor: Theme.PrimaryGrey100,
              borderRadius: 2,
              display: 'flex',
              flexDirection: 'column',
              minHeight: 0,
              maxHeight: { xs: 280, md: 'none' },
            }}
          >
            <Typography variant="overline" color={Theme.PrimaryGrey900}>
              Categorical fields
            </Typography>
            <Box sx={{ my: 1 }}>
              <SearchInput
                value={fieldSearch}
                onChange={(e) => setFieldSearch(e.target.value)}
                placeholder="Search fields"
                label="Search fields"
              />
            </Box>
            <List disablePadding sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
              {visibleFields.map((field) => {
                const fieldDraft = draft[field.projectFieldId];
                const hasDraft = fieldDraft !== undefined;
                const assigned = countAssigned(field);
                const total = field.validValuesColours.length;
                const label =
                  (hasDraft && 'Draft') ||
                  (assigned === 0 && 'Not set') ||
                  `${assigned} / ${total}`;
                return (
                  <ListItemButton
                    key={field.fieldName}
                    selected={field.projectFieldId === selectedFieldScheme.projectFieldId}
                    onClick={() => setSelectedFieldScheme(field)}
                    sx={{ borderRadius: 1, justifyContent: 'space-between' }}
                  >
                    <Typography variant="body2" noWrap>
                      {field.fieldName}
                    </Typography>
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.75,
                        ml: 1,
                        flexShrink: 0,
                      }}
                    >
                      {hasDraft && (
                        <Box
                          title="Unsaved changes"
                          sx={{
                            width: 6,
                            height: 6,
                            borderRadius: '50%',
                            backgroundColor: Theme.SecondaryBlue,
                            flexShrink: 0,
                          }}
                        />
                      )}
                      <Typography
                        variant="caption"
                        sx={{
                          lineHeight: 1,
                          color: hasDraft ? Theme.SecondaryBlue : Theme.PrimaryGrey900,
                          fontWeight: hasDraft ? 500 : 'normal',
                        }}
                      >
                        {label}
                      </Typography>
                    </Box>
                  </ListItemButton>
                );
              })}
            </List>
          </Box>
          <Box
            sx={{
              flex: { md: 1 },
              minWidth: 0,
              minHeight: 0,
              display: 'flex',
              flexDirection: 'column',
              height: { xs: 420, md: 'auto' }, // fixed when stacked on mobile, stretches on desktop
              overflow: 'hidden', // safety net: nothing can paint outside the card
            }}
          >
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexDirection: { xs: 'column', sm: 'row' },
                gap: 1,
                pb: 1,
                flexShrink: 0,
              }}
            >
              <Typography sx={{ fontWeight: 'bold' }}>{selectedFieldScheme.fieldName}</Typography>
              <SearchInput
                value={valueSearch}
                onChange={(e) => setValueSearch(e.target.value)}
                placeholder="Search values"
                label="Search values"
              />
            </Box>

            {!editable && (
              <Box sx={{ px: 3, py: 1, backgroundColor: 'action.hover', flexShrink: 0 }}>
                <Typography variant="body2" color={Theme.PrimaryGrey600}>
                  View only. Project admins can change these colours.
                </Typography>
              </Box>
            )}

            <Box
              sx={{
                flex: 1,
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
                border: 1,
                borderColor: Theme.PrimaryGrey100,
                borderRadius: 1,
                overflow: 'hidden', // clips the table to the rounded corners

                // Pass the height down to the element that scrolls
                '& .p-datatable': {
                  flex: 1,
                  minHeight: 0,
                  display: 'flex',
                  flexDirection: 'column',
                },
                '& .p-datatable-wrapper, & .p-datatable-table-container': {
                  flex: 1,
                  minHeight: 0,
                  overflowY: 'auto',
                },
                '& thead th': {
                  position: 'sticky',
                  top: 0,
                  zIndex: 1,
                  backgroundColor: Theme.PrimaryGrey100, // must be opaque
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  height: 40,
                  py: 0,
                  px: 2,
                  borderBottom: 1,
                  borderColor: Theme.PrimaryGrey100,
                },
                '& tbody td': {
                  height: 44,
                  py: 0,
                  px: 2,
                  borderBottom: 1,
                  borderColor: Theme.PrimaryGrey100,
                },
                '& tbody tr:last-of-type td': { borderBottom: 0 },
              }}
            >
              <DataTable
                value={rows}
                key={isEditing ? 'editing' : 'viewing'}
                tableStyle={{ width: '100%', tableLayout: 'auto' }}
                removableSort
                sortIcon={sortIcon}
              >
                <Column
                  field="value"
                  header="Valid value"
                  sortable
                  headerStyle={{ width: '1%', whiteSpace: 'nowrap' }}
                  bodyStyle={{ width: '1%', whiteSpace: 'nowrap' }}
                  body={(rowData) => (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      <Typography
                        variant="body2"
                        sx={{ fontWeight: rowData.isDefault ? 'bold' : 'normal' }}
                      >
                        {rowData.value}
                      </Typography>
                      {rowData.isDefault && (
                        <InfoPopover label="About the empty / missing value">
                          <Typography variant="body2">
                            Used for records where this field is blank or has no value. If no colour
                            is set, a default colour will be used.
                          </Typography>
                        </InfoPopover>
                      )}
                    </Box>
                  )}
                />

                <Column
                  field="colour"
                  header="Colour"
                  sortable
                  headerStyle={{ width: '1%', whiteSpace: 'nowrap' }}
                  bodyStyle={{ width: '1%', whiteSpace: 'nowrap' }}
                  body={(rowData) => {
                    const field = selectedFieldScheme!;

                    // Default null / missing colour for a field
                    if (rowData.isDefault) {
                      return renderColourCell(
                        rowData.colour ?? NULL_COLOUR,
                        (colour) => handleNullColourChange(field, colour),
                        false, // Null colour cannot be cleared
                        NULL_COLOUR, // reset colour for the null value
                      );
                    }

                    return renderColourCell(
                      rowData.colour,
                      (colour) =>
                        handleValueColourChange(
                          field,
                          rowData.validValueId,
                          rowData.savedColour,
                          colour,
                        ),
                      true,
                    );
                  }}
                />

                <Column
                  field="status"
                  header="Status"
                  sortable
                  body={(rowData) => {
                    const chip = STATUS_CHIP[rowData.status as ColourStatus] ?? {
                      label: String(rowData.status ?? 'Unknown'),
                      bg: '#e5e7eb',
                      text: '#374151',
                    };
                    return (
                      <Chip
                        size="small"
                        label={chip.label}
                        sx={{ backgroundColor: chip.bg, color: chip.text, transition: 'none' }}
                      />
                    );
                  }}
                />
              </DataTable>
            </Box>
          </Box>
        </Box>
      )}
      {schemeOn && colourSchemeLoaded && !selectedFieldScheme?.fieldName && (
        <Typography variant="body1" color={Theme.PrimaryGrey600}>
          No categorical field in project.
        </Typography>
      )}
    </Paper>
  );
}

export default ColourScheme;
