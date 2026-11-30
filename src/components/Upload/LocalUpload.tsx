import { Close, FileUpload } from '@mui/icons-material';
import { Alert, Box, Button, IconButton, OutlinedInput, Stack, Typography } from '@mui/material';
import Grid from '@mui/material/Grid2';
import Papa, { type ParseResult } from 'papaparse';
import { useEffect, useState } from 'react';
import { addMetadata, clearMetadata, selectMetadataFilename } from '../../app/projectMetadataSlice';
import { useAppDispatch, useAppSelector } from '../../app/store';
import { addTree, deleteTree, selectNextTreeIndex, selectTrees } from '../../app/treeSlice';
import { LOCAL_PROJECT } from '../../constants/standaloneClientConstants';
import type { DropFileUpload } from '../../types/DropFileUpload';
import type { DeducedField } from '../../types/dtos';
import type { Sample } from '../../types/sample.interface';
import { buildFieldListAndUpdateData } from '../../utilities/standaloneClientUtils';
import FieldUploadCheck from './FieldUploadCheck';
import FileDragDrop from './FileDragDrop';

// TODO add option to use local storage

const getSuffix = (file: DropFileUpload) => `.${file.file.name.split('.').pop() ?? ''}`;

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

  // When metadata file added, show and update fields table
  // When metadata file removed, hide fields table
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
            setParsedMetadata([]);
            setParsedFields([]);
            return;
          }

          if (result.data.length === 0) {
            setParseErrors(['File appears to contain no records']);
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

          // TODO need to get errors or warnings from this function
          const fields: DeducedField[] = buildFieldListAndUpdateData(csvData, fieldNames);
          setParsedMetadata(csvData);
          setParsedFields(fields);
        },
      });
    }
    if (metadataFilePending) {
      parseCSV(files[0].file);
    } else {
      setParseErrors([]);
    }
    setShowFieldsTable(parsedMetadata.length > 0);

    // Reset tree name only when tree file added; user may then edit it
    if (treeFilePending) {
      setNewTreeName(`Tree ${nextTreeIndex}`);
    }
  }, [files, metadataFilePending, parsedMetadata.length, treeFilePending, nextTreeIndex]);

  const handleMetadataAdded = async () => {
    dispatch(
      addMetadata({
        uploadedData: parsedMetadata,
        uploadedFields: parsedFields,
        filename: files[0].file.name,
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
            Metadata can be added in tabular (CSV) format. The Seq_ID column will be used as the
            unique identifier to match to tree nodes.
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
          {showFieldsTable && (
            <Grid size={12}>
              <FieldUploadCheck
                fields={parsedFields}
                setFields={setParsedFields}
                csvData={parsedMetadata}
                setParseErrors={setParseErrors}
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
