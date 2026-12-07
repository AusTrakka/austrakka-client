import {
  Add,
  DeleteOutline,
  InfoOutlined,
  VisibilityOffOutlined,
  VisibilityOutlined,
} from '@mui/icons-material';
import {
  type AlertColor,
  Box,
  Button,
  IconButton,
  Paper,
  Popover,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { type MouseEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useApi } from '../../app/ApiContext';
import { Theme } from '../../assets/themes/theme';
import LoadingState from '../../constants/loadingState';
import { ResponseType } from '../../constants/responseType';
import type { ProjectField, ProjectFieldPatch, ProjectFieldPost } from '../../types/dtos';
import type { ResponseObject } from '../../types/responseObject.interface';
import {
  addProjectFields,
  deleteProjectFields,
  getProjectFields,
  updateProjectFields,
} from '../../utilities/resourceUtils';
import sortIcon from '../TableComponents/SortIcon';
import EditButtons from '../Users/EditButtons';
import AddFieldsDialog from './AddFieldsSection';
import {
  type ConfiguredField,
  type FieldHelperContent,
  type FieldSourceType,
  fieldHelpers,
  readableNames,
  SEQ_ID_FIELD,
  sourceApiNames,
  sourceLabels,
  toConfiguredField,
} from './projectMeta';
import { TwoOptionToggle } from './TwoOptionSlider';

interface ProjectFieldSectionProps {
  projectAbbrev: string | undefined;
  editable: boolean;
  onSaveResult: (severity: AlertColor, message: string) => void;
}

interface SourceToggleProps {
  value: FieldSourceType;
  onChange: (source: FieldSourceType) => void;
}

function SourceToggle({ value, onChange }: SourceToggleProps) {
  return (
    <TwoOptionToggle<FieldSourceType>
      ariaLabel="Field source"
      options={[
        { value: 'dataset', label: sourceLabels.dataset },
        { value: 'sampleflat', label: sourceLabels.sampleflat },
      ]}
      value={value}
      onChange={onChange}
    />
  );
}

export default function ProjectFieldSection(props: ProjectFieldSectionProps) {
  const { projectAbbrev, editable, onSaveResult } = props;
  const { token, tokenLoading } = useApi();

  const [canonicalFields, setCanonicalFields] = useState<ConfiguredField[]>([]);
  const [draftFields, setDraftFields] = useState<ConfiguredField[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [infoPopover, setInfoPopover] = useState<{
    anchorEl: HTMLElement;
    helper: FieldHelperContent;
  } | null>(null);

  const hasPendingChanges = JSON.stringify(canonicalFields) !== JSON.stringify(draftFields);

  const existingFieldNames = useMemo(
    () => canonicalFields.map((field) => field.fieldName),
    [canonicalFields],
  );

  const fetchFields = useCallback(async () => {
    if (!projectAbbrev) return;

    const res: ResponseObject<ProjectField[]> = await getProjectFields(projectAbbrev, token);

    if (res.status !== ResponseType.Success) {
      setErrorMessage(res.message ?? 'Failed to load configured fields.');
      setIsLoading(false);
      return;
    }

    const fields = [...(res.data ?? [])]
      .sort((a, b) => a.columnOrder - b.columnOrder)
      .map(toConfiguredField);

    setErrorMessage(null);
    setCanonicalFields(fields);
    setDraftFields(fields);
    setIsLoading(false);
  }, [projectAbbrev, token]);

  useEffect(() => {
    if (tokenLoading !== LoadingState.IDLE && tokenLoading !== LoadingState.LOADING) {
      void fetchFields();
    }
  }, [fetchFields, tokenLoading]);

  const handleSourceChange = (id: string, source: FieldSourceType) => {
    setDraftFields((prev) => prev.map((row) => (row.id === id ? { ...row, source } : row)));
  };

  const handleHiddenChange = (id: string, hidden: boolean) => {
    setDraftFields((prev) => prev.map((row) => (row.id === id ? { ...row, hidden } : row)));
  };

  const handleRemoveRow = (id: string) => {
    setDraftFields((prev) => prev.filter((row) => row.id !== id));
  };

  const handleOpenHelper = (event: MouseEvent<HTMLElement>, helper: FieldHelperContent) => {
    event.stopPropagation();
    setInfoPopover({ anchorEl: event.currentTarget, helper });
  };

  const handleCloseHelper = () => {
    setInfoPopover(null);
  };

  const handleAddFields = async (
    fieldNames: string[],
    source: FieldSourceType,
  ): Promise<string | null> => {
    if (!projectAbbrev) return 'Could not add fields';

    const body: ProjectFieldPost = {
      fieldAndSourceDTOs: fieldNames.map((fieldName) => ({
        fieldName,
        restrictionName: sourceApiNames[source],
        hidden: false,
      })),
    };
    const res = await addProjectFields(projectAbbrev, body, token);

    if (res.status !== ResponseType.Success) {
      return res.message ?? 'Could not add fields';
    }

    await fetchFields();
    onSaveResult('success', 'Fields added successfully');
    return null;
  };

  const handleSave = async () => {
    if (!projectAbbrev) return;
    setIsSaving(true);

    try {
      const draftIds = new Set(draftFields.map((f) => f.id));
      const removed = canonicalFields.filter((f) => !draftIds.has(f.id));

      const patches = draftFields.flatMap((field) => {
        const original = canonicalFields.find((c) => c.id === field.id);
        if (!original) return [];

        const patch: ProjectFieldPatch = { fieldName: field.fieldName };
        if (original.source !== field.source) {
          patch.restrictionName = sourceApiNames[field.source];
        }
        if (original.hidden !== field.hidden) {
          patch.hidden = field.hidden;
        }

        return patch.restrictionName !== undefined || patch.hidden !== undefined ? [patch] : [];
      });

      if (removed.length > 0) {
        const res = await deleteProjectFields(
          projectAbbrev,
          removed.map((f) => f.fieldName),
          token,
        );
        if (res.status !== ResponseType.Success) {
          onSaveResult('error', res.message ?? 'Could not remove fields');
          return;
        }
      }

      if (patches.length > 0) {
        const res = await updateProjectFields(projectAbbrev, patches, token);
        if (res.status !== ResponseType.Success) {
          onSaveResult('error', res.message ?? 'Could not update fields');
          return;
        }
      }

      setCanonicalFields(draftFields);
      setIsEditing(false);
      onSaveResult('success', 'Field configuration updated successfully');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setDraftFields(canonicalFields);
    setIsEditing(false);
  };

  const renderColumnHeader = (key: string, centered = false) => {
    const helper = fieldHelpers[key];

    return (
      <Box
        component="span"
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: centered ? 'center' : 'flex-start',
          gap: 0.5,
          width: centered ? '100%' : 'auto',
        }}
      >
        <span>{readableNames[key]}</span>
        <IconButton
          size="small"
          onClick={(e) => handleOpenHelper(e, helper)}
          aria-label={`More info about ${helper.title}`}
          sx={{ p: 0.25 }}
        >
          <InfoOutlined color="secondary" sx={{ fontSize: '1rem' }} />
        </IconButton>
      </Box>
    );
  };

  const sourceBody = (row: ConfiguredField) =>
    isEditing && row.source !== 'both' ? (
      <SourceToggle value={row.source} onChange={(source) => handleSourceChange(row.id, source)} />
    ) : (
      sourceLabels[row.source]
    );

  const showBody = (row: ConfiguredField) => {
    const EyeIcon = row.hidden ? VisibilityOffOutlined : VisibilityOutlined;
    const color = row.hidden ? Theme.SecondaryOrange : Theme.PrimaryGrey500;
    const action = row.hidden ? 'show' : 'hide';
    const state = row.hidden ? 'Hidden' : 'Shown';

    return (
      <Box sx={{ display: 'grid', placeItems: 'center', width: '100%' }}>
        <Tooltip title={isEditing ? `${state} - click to ${action}` : ''} arrow placement="top">
          <span>
            <IconButton
              size="small"
              disabled={!isEditing}
              onClick={() => handleHiddenChange(row.id, !row.hidden)}
              aria-label={`${action} ${row.fieldName}`}
              sx={{
                color,
                '&.Mui-disabled': { color },
              }}
            >
              <EyeIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
      </Box>
    );
  };

  const actionsBody = (row: ConfiguredField) =>
    isEditing && row.fieldName !== SEQ_ID_FIELD ? (
      <Box sx={{ display: 'grid', placeItems: 'center', width: '100%' }}>
        <Tooltip title="Remove field" arrow placement="top">
          <IconButton
            size="small"
            color="error"
            onClick={() => handleRemoveRow(row.id)}
            aria-label={`Remove ${row.fieldName}`}
          >
            <DeleteOutline fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>
    ) : null;

  const header = () => (
    <Stack direction="row" alignItems="center" gap={1.5} sx={{ width: '100%', pb: 2 }}>
      <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold', lineHeight: 1 }}>
        Field Configuration
      </Typography>

      <Box sx={{ ml: 'auto' }}>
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
    </Stack>
  );

  return (
    <Paper
      elevation={1}
      sx={{
        height: '600px',
        maxWidth: '900px',
        p: '10px 20px 20px',
        display: 'flex',
        flexDirection: 'column',
        '& .p-datatable-header': { p: 0, border: 0 },
      }}
    >
      {isLoading ? (
        <Typography variant="body1" color="primary">
          Loading field configuration
        </Typography>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          {errorMessage ? (
            <Typography variant="body1" color="error">
              {errorMessage}
            </Typography>
          ) : (
            <>
              <DataTable
                emptyMessage="No fields configured yet"
                key={isEditing ? 'editing' : 'viewing'}
                value={isEditing ? draftFields : canonicalFields}
                dataKey="id"
                scrollable
                header={header}
                size="small"
                scrollHeight="flex"
                removableSort
                sortIcon={sortIcon}
                tableStyle={{ width: '100%' }}
                className="my-flexible-table"
                style={{ padding: '0.5rem' }}
              >
                <Column
                  field="fieldName"
                  header={readableNames.fieldName}
                  headerClassName="custom-title"
                  className="flexible-column"
                  style={{ flex: '0 0 14rem', minWidth: '14rem' }}
                />
                <Column
                  field="source"
                  header={renderColumnHeader('source')}
                  body={sourceBody}
                  headerClassName="custom-title"
                  className="flexible-column"
                  style={{
                    flex: '1 1 14rem',
                    minWidth: '13rem',
                    maxWidth: '22rem',
                  }}
                />
                <Column
                  header={renderColumnHeader('selected', true)}
                  body={showBody}
                  align="center"
                  alignHeader="center"
                  style={{ flex: '0 0 7rem' }}
                />
                <Column body={actionsBody} align="center" style={{ flex: '0 0 3.25rem' }} />
              </DataTable>

              <Box sx={{ pt: 1.5, px: 1, visibility: isEditing ? 'visible' : 'hidden' }}>
                <Button
                  variant="contained"
                  size="small"
                  color="primary"
                  startIcon={<Add />}
                  disabled={hasPendingChanges}
                  onClick={() => setAddDialogOpen(true)}
                >
                  Add Fields
                </Button>
              </Box>
            </>
          )}
        </Box>
      )}

      <Popover
        open={Boolean(infoPopover)}
        anchorEl={infoPopover?.anchorEl}
        onClose={handleCloseHelper}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{
          paper: {
            sx: {
              p: 2,
              maxWidth: 320,
              boxShadow: 3,
              borderRadius: 2,
              bgcolor: 'background.paper',
            },
          },
        }}
      >
        {infoPopover && (
          <Stack spacing={1}>
            <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
              {infoPopover.helper.title}
            </Typography>
            <Typography variant="body2">{infoPopover.helper.summary}</Typography>
            {infoPopover.helper.items?.map((item) => (
              <Typography key={item.label} variant="body2">
                <strong>• {item.label}:</strong> {item.detail}
              </Typography>
            ))}
          </Stack>
        )}
      </Popover>

      <AddFieldsDialog
        open={addDialogOpen}
        onClose={() => setAddDialogOpen(false)}
        onAdd={handleAddFields}
        existingFieldNames={existingFieldNames}
      />
    </Paper>
  );
}
