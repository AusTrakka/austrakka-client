import { type AlertColor, Chip, List, ListItemButton, Switch } from '@mui/material';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import { FilterMatchMode } from 'primereact/api';
import { Column } from 'primereact/column';
import { ColumnGroup } from 'primereact/columngroup';
import type { DataTableFilterMeta } from 'primereact/datatable';
import { DataTable } from 'primereact/datatable';
import { Row } from 'primereact/row';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { useApi } from '../../../app/ApiContext';
import { fetchColourScheme, selectProjectColourScheme } from '../../../app/projectMetadataSlice';
import { useAppDispatch, useAppSelector } from '../../../app/store';
import { Theme } from '../../../assets/themes/theme';
import { ResponseType } from '../../../constants/responseType';
import type { Project, ProjectFieldColours, ProjectFieldColoursPatch } from '../../../types/dtos';
import { sameColour } from '../../../utilities/colourUtils';
import { putProjectDetails, updateProjectColourScheme } from '../../../utilities/resourceUtils';
import { ColourPickerBox } from '../../Common/ColourPickerBox';
import { InfoPopover } from '../../Common/InfoPopover';
import { ScrollMoreHint } from '../../Common/ScrollMoreHint';
import SearchInput from '../../TableComponents/SearchInput';
import sortIcon from '../../TableComponents/SortIcon';
import EditButtons from '../../Users/EditButtons';
import { toProjectPut } from '../projectMeta';
import { useDraftState } from '../useDraftState';
import {
  type ColourDraft,
  type ColourRow,
  ColourStatus,
  type ColourStatusType,
  type FieldDraft,
  NULL_COLOUR,
  NULL_COLOUR_KEY,
  PANEL_HEIGHT,
  STATUS_CHIP,
} from './colourSchemeMeta';

// Builds the payload for updating the project field colours based on the current draft
const buildPayload = (draft: ColourDraft): ProjectFieldColoursPatch[] => {
  const patches: ProjectFieldColoursPatch[] = [];

  for (const [fieldKey, fieldDraft] of Object.entries(draft)) {
    const projectFieldId = Number(fieldKey);
    const validValuesColours: { validValueId: number; colour: string | null }[] = [];

    for (const [valueKey, colour] of Object.entries(fieldDraft.validValuesColours)) {
      const validValueId = Number(valueKey);
      validValuesColours.push({ validValueId, colour });
    }

    const patch: ProjectFieldColoursPatch = { projectFieldId, validValuesColours };

    // Null is a real change (reset to default)
    if ('nullValueColour' in fieldDraft) {
      patch.nullValueColour = fieldDraft.nullValueColour;
    }

    patches.push(patch);
  }

  return patches;
};

interface ColourSchemeProps {
  projectAbbrev: string | undefined;
  project: Project | null;
  editable: boolean;
  onSaved: () => Promise<void>;
  onSaveResult: (severity: AlertColor, message: string) => void;
}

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
  const [selectedFieldScheme, setSelectedFieldScheme] = useState<ProjectFieldColours | null>(null); // Currently selected field scheme for editing
  const { draft, setDraft, isDirty } = useDraftState<ColourDraft>({});
  const schemeSwitchChanged = schemeOn !== savedSchemeOn;
  const hasPendingChanges = isDirty || schemeSwitchChanged;

  const [fieldSearch, setFieldSearch] = useState('');
  const [validValuesFilter, setValidValueFilters] = useState<DataTableFilterMeta>({
    global: { value: null, matchMode: FilterMatchMode.CONTAINS },
  });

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

      // Update colours PATCH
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

      // Colour scheme on/off switch PUT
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

  const isEmptyDraft = (fd: FieldDraft) =>
    !(NULL_COLOUR_KEY in fd) && Object.keys(fd.validValuesColours).length === 0;

  // Compute the value rows and default row for the currently selected field scheme, taking into account any draft changes
  const { valueRows, defaultRow } = useMemo(() => {
    const fieldScheme = selectedFieldScheme;
    if (!fieldScheme) return { valueRows: [], defaultRow: null };

    const fieldDraft = draft[fieldScheme.projectFieldId];

    // Map each valid value to its current colour, considering any draft changes
    const valueRows: ColourRow[] = fieldScheme.validValuesColours.map((row) => {
      const isDraft =
        fieldDraft?.validValuesColours !== undefined &&
        row.validValueId in fieldDraft.validValuesColours;
      const current = isDraft ? fieldDraft.validValuesColours[row.validValueId] : row.colour;

      let status: ColourStatusType = ColourStatus.Automatic;
      if (isDraft) {
        status = ColourStatus.Draft;
      } else if (row.colour) {
        status = ColourStatus.Assigned;
      }

      // Return the row with the current colour and status
      return {
        ...row,
        colour: current ?? null,
        savedColour: row.colour ?? null,
        status,
        isDefault: false,
      };
    });

    // Determine the current colour and status for the null/empty value colour
    const nullIsDraft = fieldDraft !== undefined && NULL_COLOUR_KEY in fieldDraft;
    const nullCurrent =
      (nullIsDraft ? fieldDraft.nullValueColour : fieldScheme.nullValueColour) ?? null;

    let nullStatus: ColourStatusType = ColourStatus.Default;
    if (nullIsDraft) {
      nullStatus = ColourStatus.Draft;
    } else if (nullCurrent) {
      nullStatus = ColourStatus.Assigned;
    }

    // Default row for the null/empty value colour
    const defaultRow: ColourRow = {
      validValueId: null,
      value: 'Empty / missing value',
      colour: nullCurrent,
      savedColour: fieldScheme.nullValueColour ?? null,
      status: nullStatus,
      isDefault: true,
    };

    return { valueRows, defaultRow };
  }, [selectedFieldScheme, draft]);

  // Update the draft for a specific field with the provided update function
  const updateFieldDraft = (fieldId: number, update: (fd: FieldDraft) => FieldDraft) => {
    setDraft((prev) => {
      const currentFieldDraft = prev[fieldId] ?? { validValuesColours: {} };
      const updatedFieldDraft = update(currentFieldDraft);

      const updatedDraft = { ...prev };
      if (isEmptyDraft(updatedFieldDraft)) {
        delete updatedDraft[fieldId];
      } else {
        updatedDraft[fieldId] = updatedFieldDraft;
      }
      return updatedDraft;
    });
  };

  // Handle changes to the colour of a specific valid value
  const handleValueColourChange = (
    field: ProjectFieldColours,
    validValueId: number,
    savedColour: string | null,
    colour: string | null,
  ) => {
    const matchesSaved = sameColour(colour, savedColour);

    updateFieldDraft(field.projectFieldId, (fieldDraft) => {
      const values = { ...fieldDraft.validValuesColours };

      if (matchesSaved) {
        delete values[validValueId];
      } else {
        values[validValueId] = colour;
      }

      return { ...fieldDraft, validValuesColours: values };
    });
  };

  // Handle changes to the colour of the null/empty value
  const handleNullColourChange = (field: ProjectFieldColours, colour: string | null) => {
    // Picking the default grey is the same as having no custom colour
    const newColour = sameColour(colour, NULL_COLOUR) ? null : colour;
    const matchesSaved = sameColour(newColour, field.nullValueColour);

    updateFieldDraft(field.projectFieldId, (fieldDraft) => {
      const updated = { ...fieldDraft };

      if (matchesSaved) {
        delete updated[NULL_COLOUR_KEY];
      } else {
        updated[NULL_COLOUR_KEY] = newColour;
      }

      return updated;
    });
  };

  // Table cell renderers
  const renderValueCell = (row: ColourRow) => (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
      <Typography variant="body2" sx={{ fontWeight: row.isDefault ? 'bold' : 'normal' }}>
        {row.value}
      </Typography>
      {row.isDefault && (
        <InfoPopover label="About the empty / missing value">
          <Typography variant="body2">
            Used for records where this field is blank or has no value. If no colour is set, a
            default colour will be used.
          </Typography>
        </InfoPopover>
      )}
    </Box>
  );

  const renderColourCell = (row: ColourRow) => {
    const field = selectedFieldScheme!;
    if (row.isDefault) {
      return (
        <ColourPickerBox
          colour={row.colour ?? NULL_COLOUR}
          setColour={isEditing ? (c) => handleNullColourChange(field, c) : undefined}
          showInputElement
          isEditing={isEditing}
          clearable={false}
          resetColour={NULL_COLOUR}
          noColourLabel="Not assigned"
        />
      );
    }
    return (
      <ColourPickerBox
        colour={row.colour}
        setColour={
          isEditing
            ? (c) => handleValueColourChange(field, row.validValueId!, row.savedColour, c)
            : undefined
        }
        showInputElement
        isEditing={isEditing}
        noColourLabel="Not assigned"
      />
    );
  };

  const renderStatusCell = (row: ColourRow) => {
    const chip = STATUS_CHIP[row.status];
    return (
      <Chip
        size="small"
        label={chip.label}
        sx={{
          backgroundColor: chip.bg,
          color: chip.text,
          transition: 'none',
          fontWeight: 'normal',
        }}
      />
    );
  };

  const columns: { field: string; header: string; body: (row: ColourRow) => ReactNode }[] = [
    { field: 'value', header: 'Valid value', body: renderValueCell },
    { field: 'colour', header: 'Colour', body: renderColourCell },
    { field: 'status', header: 'Status', body: renderStatusCell },
  ];

  const footerCellStyle = {
    backgroundColor: Theme.PrimaryGrey100,
    fontWeight: 'normal',
  };

  const footerGroup = defaultRow && (
    <ColumnGroup>
      <Row>
        {columns.map((col) => (
          <Column key={col.field} footer={col.body(defaultRow)} footerStyle={footerCellStyle} />
        ))}
      </Row>
    </ColumnGroup>
  );

  const tableKey = selectedFieldScheme
    ? `${isEditing ? 'editing' : 'viewing'}-${selectedFieldScheme.projectFieldId}`
    : 'none';

  return (
    <Paper
      elevation={1}
      sx={{
        p: 3,
        display: 'flex',
        flexDirection: 'column',
        gap: 1,
        maxWidth: '1200px',
      }}
    >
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
        When switched on, custom project colour schemes are applied in every project view by
        default, including the project dashboard, plots and trees. Only project admins can turn this
        on or off.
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
                value={(validValuesFilter.global as { value: string | null }).value ?? ''}
                onChange={(e) =>
                  setValidValueFilters({
                    global: { value: e.target.value, matchMode: FilterMatchMode.CONTAINS },
                  })
                }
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

            <ScrollMoreHint
              remeasureKey={tableKey}
              bottomOffset={56} // clears the pinned footer row
              sx={{
                flex: 1,
                minHeight: 0,
                border: 1,
                borderColor: Theme.PrimaryGrey100,
                borderRadius: 1,
                overflow: 'hidden',
              }}
            >
              <DataTable
                key={tableKey}
                value={valueRows}
                footerColumnGroup={footerGroup}
                filters={validValuesFilter}
                globalFilterFields={['value']}
                tableStyle={{ width: '100%', tableLayout: 'auto' }}
                removableSort
                sortIcon={sortIcon}
                scrollable
                scrollHeight="flex"
              >
                {columns.map((col) => (
                  <Column
                    key={col.field}
                    field={col.field}
                    header={col.header}
                    body={col.body}
                    sortable
                    headerStyle={{
                      width: '1%',
                      whiteSpace: 'nowrap',
                      backgroundColor: Theme.PrimaryGrey100,
                    }}
                    bodyStyle={{ width: '1%', whiteSpace: 'nowrap' }}
                  />
                ))}
              </DataTable>
            </ScrollMoreHint>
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
