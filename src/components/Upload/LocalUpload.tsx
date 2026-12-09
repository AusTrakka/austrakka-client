import { Close, FileUpload } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  OutlinedInput,
  Select,
  Stack,
  Typography,
} from '@mui/material';
import Grid from '@mui/material/Grid2';
import Papa, { type ParseResult } from 'papaparse';
import { useEffect, useState } from 'react';
import { addMetadata, clearMetadata, selectMetadataFilename } from '../../app/projectMetadataSlice';
import { useAppDispatch, useAppSelector } from '../../app/store';
import { addTree, deleteTree, selectNextTreeIndex, selectTrees } from '../../app/treeSlice';
import { SAMPLE_ID_FIELD } from '../../constants/metadataConsts';
import { LOCAL_PROJECT } from '../../constants/standaloneClientConstants';
import type { DropFileUpload } from '../../types/DropFileUpload';
import type { DeducedField } from '../../types/dtos';
import type { Sample } from '../../types/sample.interface';
import { buildFieldListAndUpdateData } from '../../utilities/standaloneClientUtils';
import FieldUploadCheck from './FieldUploadCheck';
import FileDragDrop from './FileDragDrop';

// TODO add option to use local storage

// NB could get weird behaviour if the user's CSV actually has a column labelled "__none__", not guarded against.
// Not severe - React console errors due to dropdown dupes, and tree nodes may match the column
const NONE_VALUE = '__none__';

const getSuffix = (file: DropFileUpload) => `.${file.file.name.split('.').pop() ?? ''}`;

// Matches the "fieldName:typeCode" header convention also understood by buildFieldListAndUpdateData
const FIELD_TYPE_SUFFIX_PATTERN = /^(\w+):(\w)$/;
const stripFieldTypeSuffix = (fieldName: string) =>
  fieldName.match(FIELD_TYPE_SUFFIX_PATTERN)?.[1] ?? fieldName;

const METADATA_FORMATS: Record<string, string> = {
  '.csv': 'text/csv', // TODO tsv, maybe later excel
  // '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
const TREE_FORMATS: Record<string, string> = {
  '.nwk': 'text/plain',
  '.newick': 'text/plain',
  '.tree': 'text/plain',
};
const validFormats = { ...METADATA_FORMATS, ...TREE_FORMATS };

function LocalUpload() {
  const dispatch = useAppDispatch();
  const [files, setFiles] = useState<DropFileUpload[]>([]);
  const [showFieldsTable, setShowFieldsTable] = useState(false);
  // Raw (unprocessed) header names and data from the CSV, prior to field type deduction;
  // kept so we can recompute fields/data when the user changes the identifier field.
  const [rawFieldNames, setRawFieldNames] = useState<string[]>([]);
  const [rawCsvData, setRawCsvData] = useState<Sample[]>([]);
  // The CSV column the user has chosen to act as the unique identifier (matches tree nodes)
  const [identifierField, setIdentifierField] = useState<string | null>(null);
  const [parsedMetadata, setParsedMetadata] = useState<Sample[]>([]);
  const [parsedFields, setParsedFields] = useState<DeducedField[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [newTreeName, setNewTreeName] = useState<string | null>(null);

  const currentCsvFilename: string | null = useAppSelector((state) =>
    selectMetadataFilename(state, LOCAL_PROJECT.abbreviation),
  );
  const nextTreeIndex = useAppSelector((state) => selectNextTreeIndex(state));
  const trees = useAppSelector((state) => selectTrees(state));

  // TODO is there a better syntax for contains?
  const metadataFilePending =
    files.length > 0 && METADATA_FORMATS[getSuffix(files[0])] !== undefined;
  const treeFilePending = files.length > 0 && TREE_FORMATS[getSuffix(files[0])] !== undefined;

  const identifierFieldOptions = Array.from(
    new Set(rawFieldNames.map((fieldName) => stripFieldTypeSuffix(fieldName))),
  );

  const submitButton = () => {
    if (metadataFilePending) {
      // Metadata file
      const metadataReady = parsedMetadata.length > 0;
      return (
        <Button
          variant="contained"
          disabled={!metadataReady}
          endIcon={<FileUpload />}
          onClick={() => handleMetadataAdded()}
        >
          Add metadata
        </Button>
      );
    }
    if (treeFilePending) {
      return (
        <Button
          variant="contained"
          endIcon={<FileUpload />}
          onClick={() => handleTreeAdded(files[0].file)}
        >
          Add tree
        </Button>
      );
    }
    return (
      <Button variant="contained" disabled endIcon={<FileUpload />}>
        Add data
      </Button>
    );
  };

  // When metadata file added, parse it and store raw fields/data; set a default identifier field.
  // When metadata file removed, hide fields table and reset raw state.
  // When tree file added, set the default tree name ( TODO and parse the tree for correctness )
  useEffect(() => {
    function parseCSV(file: File) {
      Papa.parse(file, {
        header: true,
        transformHeader: (header) => header.trim(),
        transform: (value) => value.trim(),
        skipEmptyLines: true,
        complete: (result: ParseResult<Sample>) => {
          if (!result.meta.fields || result.meta.fields.length === 0) {
            setParseErrors(['Unable to parse CSV header']);
            setRawCsvData([]);
            setRawFieldNames([]);
            setParsedMetadata([]);
            setParsedFields([]);
            return;
          }

          if (result.data.length === 0) {
            setParseErrors(['File appears to contain no records']);
            setRawCsvData([]);
            setRawFieldNames([]);
            setParsedMetadata([]);
            // We do have fields in this case but haven't attempted to deduce types, and there
            // is no point in listing fields if there's no data
            setParsedFields([]);
            return;
          }

          const csvData = result.data;
          const fieldNames: string[] = result.meta.fields;

          // Parse error which has still resulted in fields & data
          // Warn the user but currently we let them use the data if they want to
          const MAX_ERRORS = 10;
          if (result.errors.length > 0) {
            let errors: string[] = [
              'CSV parse error, loaded data may be incorrect:',
              ...result.errors.map((err) =>
                err.row ? `Row ${err.row}: ${err.message}` : err.message,
              ),
            ];
            const num_errors = errors.length;
            if (num_errors > MAX_ERRORS) {
              errors = [
                ...errors.slice(0, MAX_ERRORS),
                `...showing ${MAX_ERRORS} of ${num_errors} errors`,
              ];
            }
            setParseErrors(errors);
          } else {
            setParseErrors([]);
          }

          setRawCsvData(csvData);
          setRawFieldNames(fieldNames);

          // Default to Seq_ID if present, otherwise the first column; preserve the user's
          // existing choice if it's still a valid field (e.g. re-parsing the same file)
          const strippedNames = fieldNames.map((fieldName) => stripFieldTypeSuffix(fieldName));
          setIdentifierField((prev) => {
            if (prev && strippedNames.includes(prev)) return prev;
            return strippedNames.includes(SAMPLE_ID_FIELD)
              ? SAMPLE_ID_FIELD
              : (strippedNames[0] ?? null);
          });
        },
      });
    }
    if (metadataFilePending) {
      parseCSV(files[0].file);
    } else {
      setParseErrors([]);
      setRawCsvData([]);
      setRawFieldNames([]);
      setIdentifierField(null);
      setParsedMetadata([]);
      setParsedFields([]);
    }

    // Reset tree name only when tree file added; user may then edit it
    if (treeFilePending) {
      setNewTreeName(`Tree ${nextTreeIndex}`);
    }
  }, [files, metadataFilePending, treeFilePending, nextTreeIndex]);

  // Recompute deduced fields and processed data whenever the raw parse result or the chosen
  // identifier field changes. This does NOT rename any columns - the identifier field keeps its
  // original name; downstream code (tree matching, etc.) is instead told which field to use.
  useEffect(() => {
    if (!metadataFilePending || rawCsvData.length === 0 || rawFieldNames.length === 0) {
      return;
    }
    if (!identifierField) {
      setParsedMetadata([]);
      setParsedFields([]);
      return;
    }
    // buildFieldListAndUpdateData mutates its data argument in place, so pass a shallow clone
    // of each row to avoid mutating rawCsvData across recomputations
    const dataClone = rawCsvData.map((row) => ({ ...row }));
    const fields = buildFieldListAndUpdateData(dataClone, rawFieldNames, identifierField);
    setParsedMetadata(dataClone);
    setParsedFields(fields);
  }, [rawCsvData, rawFieldNames, identifierField, metadataFilePending]);

  useEffect(() => {
    setShowFieldsTable(parsedMetadata.length > 0);
  }, [parsedMetadata.length]);

  const handleMetadataAdded = async () => {
    if (!identifierField) return;
    dispatch(
      addMetadata({
        uploadedData: parsedMetadata,
        uploadedFields: parsedFields,
        filename: files[0].file.name,
        identifierField,
      }),
    );
    // TODO is there a failure case here? handle ingestion errors resulting from e.g. wrong field types

    setFiles([]);
  };

  const handleTreeAdded = async (file: File) => {
    const reader = new FileReader();
    reader.readAsText(file);
    reader.onload = (event) => {
      const newickString = event.target?.result as string;
      dispatch(
        addTree({
          name: newTreeName,
          newickTree: newickString,
        }),
      );
    };
    setFiles([]);
  };

  const handleClearMetadata = () => {
    dispatch(clearMetadata());
  };

  const handleDeleteTree = (treeId: number) => {
    dispatch(deleteTree(treeId));
  };

  const renderDataSummary = () => (
    <Box
      sx={{
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 1,
        padding: 2,
      }}
    >
      <Stack spacing={1}>
        <Stack direction="row" alignItems="center" justifyContent="space-between">
          <Typography variant={'body1'}>Metadata: {currentCsvFilename ?? 'None'}</Typography>
          <Button
            size="small"
            variant="outlined"
            disabled={!currentCsvFilename}
            onClick={handleClearMetadata}
          >
            Clear
          </Button>
        </Stack>
        <Typography variant={'body1'}>Trees: {trees.length === 0 && 'None'}</Typography>
        {trees.length > 0 &&
          trees.map((tree) => (
            <Stack
              key={tree.treeId}
              direction="row"
              alignItems="center"
              justifyContent="space-between"
              sx={{ pl: 1 }}
            >
              <Typography variant={'body2'}>{tree.treeName}</Typography>
              <IconButton
                size="small"
                aria-label={`Delete ${tree.treeName}`}
                onClick={() => handleDeleteTree(tree.treeId)}
              >
                <Close fontSize="small" />
              </IconButton>
            </Stack>
          ))}
      </Stack>
    </Box>
  );

  return (
    <>
      <Typography variant="h2" paddingBottom={1} color="primary">
        Add Data
      </Typography>
      <Grid
        container
        spacing={2}
        sx={{ paddingBottom: 4 }}
        justifyContent="space-between"
        alignItems="center"
      >
        <Grid size={{ md: 12, lg: 9 }}>
          <Typography variant="subtitle2" paddingBottom={1}>
            Drag-and-drop a sample metadata file or tree file to add it.
            <br />
            Metadata can be added in tabular (CSV) format. By default the Seq_ID column (if present)
            will be used as the unique identifier to match to tree nodes, but you may choose a
            different column below.
            <br />
            Trees can be added in newick format. Multiple newick trees can be added in succession.
          </Typography>
        </Grid>
      </Grid>
      <Grid container spacing={1} alignItems="flex-start" sx={{ paddingBottom: 6 }}>
        <Grid size={12}>
          <Typography variant="h4" color="primary">
            Select metadata or tree file
          </Typography>
        </Grid>
        <Grid container size={{ md: 6, xs: 12 }}>
          <Grid size={12}>
            <FileDragDrop
              files={files}
              setFiles={setFiles}
              validFormats={validFormats}
              multiple={false}
            />
          </Grid>
          <Grid container size={12} justifyContent="flex-end" sx={{ paddingBottom: 2 }}>
            {submitButton()}
          </Grid>
        </Grid>
        <Grid container spacing={1} size={{ md: 6, xs: 12 }}>
          {parseErrors.length > 0 && (
            <Grid size={12}>
              <Alert severity="error">
                {parseErrors.map((err) => (
                  <Typography key={err}>{err}</Typography>
                ))}
              </Alert>
            </Grid>
          )}
          {
            // only one warning case currently; will want to add a variable if there are more
            identifierField === NONE_VALUE && (
              <Grid size={12}>
                <Alert severity="warning">
                  No unique identifier field selected; will not be able to match metadata to tree
                  nodes
                </Alert>
              </Grid>
            )
          }
          {metadataFilePending && identifierFieldOptions.length > 0 && (
            <Grid size={12} sx={{ paddingTop: 1, paddingBottom: 1 }}>
              <FormControl size="small" sx={{ minWidth: 250 }}>
                <InputLabel id="identifier-field-label">Identifier column</InputLabel>
                <Select
                  labelId="identifier-field-label"
                  label="Identifier column"
                  value={identifierField ?? NONE_VALUE}
                  onChange={(e) => setIdentifierField(e.target.value)}
                >
                  <MenuItem key={NONE_VALUE} value={NONE_VALUE}>
                    --
                  </MenuItem>
                  {identifierFieldOptions.map((fieldName) => (
                    <MenuItem key={fieldName} value={fieldName}>
                      {fieldName}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          )}
          {showFieldsTable && identifierField && (
            <Grid size={12}>
              <FieldUploadCheck
                fields={parsedFields}
                setFields={setParsedFields}
                csvData={parsedMetadata}
                setParseErrors={setParseErrors}
                identifierField={identifierField}
              />
            </Grid>
          )}
          {treeFilePending && (
            <Grid size={12} container alignItems="center" spacing={1}>
              <Grid>
                <Typography>New tree:</Typography>
              </Grid>
              <Grid>
                <OutlinedInput
                  value={newTreeName}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                    setNewTreeName(e.target.value)
                  }
                  size="small"
                  sx={{ width: 250 }}
                />
              </Grid>
            </Grid>
          )}
          <Grid size={12}>{renderDataSummary()}</Grid>
        </Grid>
      </Grid>
    </>
  );
}
export default LocalUpload;
