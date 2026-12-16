import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material';
import { FilterMatchMode } from 'primereact/api';
import { Column } from 'primereact/column';
import {
  DataTable,
  type DataTableFilterMeta,
  type DataTableFilterMetaData,
} from 'primereact/datatable';
import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useApi } from '../../app/ApiContext';
import LoadingState from '../../constants/loadingState';
import { ResponseType } from '../../constants/responseType';
import type { MetaDataColumn } from '../../types/dtos';
import type { ResponseObject } from '../../types/responseObject.interface';
import { getFieldsV2 } from '../../utilities/resourceUtils';
import { TwoOptionToggle } from '../Common/TwoOptionSlider';
import { FIELD_TYPE_COLOURS, type FieldType } from '../Fields/fieldsMeta';
import SearchInput from '../TableComponents/SearchInput';
import sortIcon from '../TableComponents/SortIcon';
import type { FieldSourceType } from './projectMeta';

interface AddFieldsDialogProps {
  open: boolean;
  onClose: () => void;
  onAdd: (fieldNames: string[], source: FieldSourceType) => Promise<string | null>;
  existingFieldNames: string[];
}

const columns = [
  { field: 'columnName', header: 'Name' },
  { field: 'primitiveType', header: 'Type' },
  { field: 'description', header: 'Description' },
];

function typeBody(row: MetaDataColumn) {
  const colour = FIELD_TYPE_COLOURS[row.primitiveType as FieldType] ?? FIELD_TYPE_COLOURS.default;

  return (
    <Chip
      size="small"
      label={row.primitiveType}
      sx={{ color: 'white', backgroundColor: colour, fontWeight: 'bold' }}
    />
  );
}

export default function AddFieldsDialog({
  open,
  onClose,
  onAdd,
  existingFieldNames,
}: AddFieldsDialogProps) {
  const { token, tokenLoading } = useApi();

  const [allFields, setAllFields] = useState<MetaDataColumn[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const [selected, setSelected] = useState<MetaDataColumn[]>([]);
  const [visibleFields, setVisibleFields] = useState<MetaDataColumn[] | null>(null);
  const [source, setSource] = useState<FieldSourceType>('dataset');
  const [submitting, setSubmitting] = useState(false);
  const [filter, setFilter] = useState<DataTableFilterMeta>({
    global: { value: null, matchMode: FilterMatchMode.CONTAINS },
  });

  const availableFields = useMemo(() => {
    const existing = new Set(existingFieldNames);
    return allFields.filter((field) => !existing.has(field.columnName));
  }, [allFields, existingFieldNames]);

  useEffect(() => {
    async function loadFields() {
      const res: ResponseObject<MetaDataColumn[]> = await getFieldsV2(token);

      if (res.status !== ResponseType.Success) {
        setErrorMessage(res.message ?? 'Failed to load fields.');
        setIsLoading(false);
        return;
      }

      const fields = [...(res.data ?? [])]
        .sort((a, b) => a.columnOrder - b.columnOrder)
        .map((field) => ({ ...field, primitiveType: field.primitiveType ?? 'categorical' }));

      setErrorMessage(null);
      setAllFields(fields);
      setIsLoading(false);
    }

    if (open && tokenLoading !== LoadingState.IDLE && tokenLoading !== LoadingState.LOADING) {
      void loadFields();
    }
  }, [open, token, tokenLoading]);

  const resetForm = () => {
    setSelected([]);
    setVisibleFields(null);
    setSource('dataset');
    setAddError(null);
    setFilter({ global: { value: null, matchMode: FilterMatchMode.CONTAINS } });
  };

  const handleClose = () => {
    if (submitting) return;
    resetForm();
    onClose();
  };

  const handleAdd = async () => {
    if (selected.length === 0) return;
    setSubmitting(true);
    setAddError(null);

    try {
      const error = await onAdd(
        selected.map((field) => field.columnName),
        source,
      );
      if (error) {
        setAddError(error);
        return;
      }
      resetForm();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const onGlobalFilterChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { value } = e.target;
    const filters = { ...filter };
    (filters.global as DataTableFilterMetaData).value = value;
    setFilter(filters);
  };

  const handleSelectionChange = (newSelection: MetaDataColumn[]) => {
    const visibleKeys = new Set((visibleFields ?? availableFields).map((f) => f.columnName));
    const hiddenSelections = selected.filter((f) => !visibleKeys.has(f.columnName));
    const merged = new Map<string, MetaDataColumn>(
      [...hiddenSelections, ...newSelection].map((f) => [f.columnName, f] as const),
    );
    setSelected([...merged.values()]);
  };

  const renderTable = () => {
    if (isLoading) {
      return (
        <Typography variant="body1" color="primary">
          Loading fields
        </Typography>
      );
    }

    if (errorMessage) {
      return (
        <Typography variant="body1" color="error">
          {errorMessage}
        </Typography>
      );
    }

    return (
      <DataTable
        value={availableFields}
        dataKey="columnName"
        selectionMode="checkbox"
        selection={selected}
        onSelectionChange={(e) => handleSelectionChange((e.value as MetaDataColumn[]) ?? [])}
        onValueChange={(value) => setVisibleFields(value as MetaDataColumn[])}
        filters={filter}
        globalFilterFields={columns.map((col) => col.field)}
        emptyMessage="No more fields available to add"
        scrollable
        scrollHeight="flex"
        size="small"
        columnResizeMode="expand"
        removableSort
        sortIcon={sortIcon}
        tableStyle={{ width: '100%' }}
        className="my-flexible-table"
        style={{ flex: 1, minHeight: 0, padding: '0.5rem' }}
      >
        <Column selectionMode="multiple" style={{ flex: '0 0 3rem' }} />
        <Column
          field="columnName"
          header="Name"
          sortable
          headerClassName="custom-title"
          className="flexible-column"
          style={{ flex: '1 1 12rem' }}
        />
        <Column
          field="primitiveType"
          header="Type"
          body={typeBody}
          sortable
          headerClassName="custom-title"
          className="flexible-column"
          style={{ flex: '0 0 8rem' }}
        />
        <Column
          field="description"
          header="Description"
          sortable
          headerClassName="custom-title"
          className="flexible-column"
          style={{ flex: '2 1 18rem', whiteSpace: 'normal' }}
        />
      </DataTable>
    );
  };

  return (
    <Dialog open={open} onClose={handleClose} fullWidth maxWidth="md">
      <DialogTitle>Add Fields</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1, height: 480 }}>
          <Stack direction="row" alignItems="center" gap={1.5}>
            <SearchInput
              value={(filter.global as DataTableFilterMetaData).value || ''}
              onChange={onGlobalFilterChange}
            />
            <Box sx={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography variant="caption" color="text.secondary">
                Source for selected fields
              </Typography>
              <TwoOptionToggle<FieldSourceType>
                ariaLabel="Source for selected fields"
                options={[
                  { value: 'dataset', label: 'Dataset' },
                  { value: 'sampleflat', label: 'Sampleflat' },
                ]}
                value={source}
                onChange={setSource}
              />
            </Box>
          </Stack>

          {addError && (
            <Alert severity="error" onClose={() => setAddError(null)}>
              {addError}
            </Alert>
          )}

          <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            {renderTable()}
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Typography variant="body2" color="text.secondary" sx={{ mr: 'auto' }}>
          {selected.length} selected
        </Typography>
        <Button onClick={handleClose} disabled={submitting}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleAdd}
          disabled={submitting || selected.length === 0}
        >
          Add
        </Button>
      </DialogActions>
    </Dialog>
  );
}
