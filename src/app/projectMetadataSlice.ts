/* eslint-disable no-param-reassign */
/* eslint-disable @typescript-eslint/brace-style */
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { MapSupportInfo } from '../components/Maps/mapMeta';
import { FieldSource } from '../constants/fieldSource';
import { SAMPLE_ID_FIELD } from '../constants/metadataConsts';
import MetadataLoadingState from '../constants/metadataLoadingState';
import { localProjectAbbrev } from '../constants/standaloneClientConstants';
import type { Field, ProjectField, ProjectView, ProjectViewField } from '../types/dtos';
import type { Sample } from '../types/sample.interface';
import {
  calculateSupportedMaps,
  calculateUniqueValues,
  getEmptyStringColumns,
  replaceDateStrings,
  replaceNullsWithEmpty,
} from './metadataSliceUtils';
import type { RootState } from './store';

export interface ProjectMetadataState {
  projectAbbrev: string | null;
  dataLoadTime: string | null;
  mergeAlgorithm: string | null;
  supportedMaps: MapSupportInfo[];
  loadingState: MetadataLoadingState;
  projectFields: ProjectField[] | null;
  fields: ProjectViewField[] | null;
  fieldUniqueValues: Record<string, string[] | null> | null;
  view: ProjectView | null;
  metadata: Sample[] | null;
  emptyColumns: string[];
  errorMessage: string | null;
  isDataStale: boolean;
  watermarkTrees: boolean;
  csvFilename: string | null;
  identifierField: string;
}

const projectMetadataInitialStateCreator = (projectAbbrev: string): ProjectMetadataState => ({
  projectAbbrev,
  dataLoadTime: null,
  mergeAlgorithm: null,
  supportedMaps: [],
  loadingState: MetadataLoadingState.IDLE,
  projectFields: null,
  fields: null,
  fieldUniqueValues: null,
  view: null,
  metadata: null,
  emptyColumns: [],
  errorMessage: null,
  isDataStale: false,
  watermarkTrees: false,
  csvFilename: null,
  identifierField: SAMPLE_ID_FIELD,
});

interface ProjectMetadataSliceState {
  data: { [projectAbbrev: string]: ProjectMetadataState };
  token: string | null; // must be provided by calling component along with each fetch request
}

const initialState: ProjectMetadataSliceState = {
  data: {},
  token: null,
};

interface AddMetadataParams {
  uploadedData: Sample[];
  uploadedFields: Field[];
  filename: string;
  // Sample identifier column for matching to e.g. tree nodes; defaults to Seq_ID (SAMPLE_ID_FIELD) if not provided.
  identifierField?: string;
}

const fieldToProjectField = (
  field: Field,
  idx: number,
  identifierField: string,
): ProjectField => ({
  ...field,
  projectFieldId: idx,
  fieldName: field.columnName,
  fieldSource: field.columnName === identifierField ? FieldSource.BOTH : FieldSource.SAMPLE,
  hidden: false,
  analysisLabels: [],
  createdBy: 'upload', // TODO why is this here?
});

const fieldToProjectViewField = (
  field: Field,
  idx: number,
  identifierField: string,
): ProjectViewField => ({
  ...field,
  projectFieldId: idx,
  projectFieldName: field.columnName,
  fieldSource: field.columnName === identifierField ? FieldSource.BOTH : FieldSource.SAMPLE,
  hidden: false,
});

export const projectMetadataSlice = createSlice({
  name: 'projectMetadata',
  initialState,
  reducers: {
    addMetadata: (state, action: PayloadAction<AddMetadataParams>) => {
      const { uploadedData, uploadedFields, filename, identifierField } = action.payload;
      const resolvedIdentifierField = identifierField ?? SAMPLE_ID_FIELD;

      // If updating existing metadata, should use existing state to return modified
      // for now just replace data

      if (!state.data[localProjectAbbrev]) {
        state.data[localProjectAbbrev] = projectMetadataInitialStateCreator(localProjectAbbrev);
      }

      const metadataState = state.data[localProjectAbbrev];

      const fieldNames = uploadedFields.map((field) => field.columnName);

      metadataState.csvFilename = filename;
      metadataState.identifierField = resolvedIdentifierField;
      metadataState.projectFields = uploadedFields.map((field, idx) =>
        fieldToProjectField(field, idx, resolvedIdentifierField),
      );
      metadataState.fields = uploadedFields.map((field, idx) =>
        fieldToProjectViewField(field, idx, resolvedIdentifierField),
      );
      metadataState.view = {
        id: 1,
        fileName: 'dummy.csv',
        blobFilePath: 'dummy.csv',
        originalFileName: 'dummy.csv', // should we use uploaded CSV name?
        isBase: true,
        fields: fieldNames,
        viewFields: fieldNames,
      };

      replaceNullsWithEmpty(uploadedData);
      metadataState.emptyColumns = getEmptyStringColumns(
        uploadedData,
        uploadedFields.map((field) => field.columnName),
      );

      metadataState.metadata = uploadedData;
      replaceDateStrings(
        uploadedData,
        metadataState.fields!,
        metadataState.fields.map((field) => field.columnName),
      );

      // Field unique values
      // For now, this is going to calculate unique vals for ALL fields!
      metadataState.fieldUniqueValues = {};
      const uniqueVals = calculateUniqueValues(
        fieldNames,
        metadataState.fields,
        uploadedData, // should be resulting merged data, if merging
      );
      const geoFields = uploadedFields
        .filter((field) => field.geoField)
        .map((field) => field.columnName!);

      metadataState.supportedMaps = calculateSupportedMaps(uniqueVals, geoFields);
      metadataState.fields!.forEach((field) => {
        metadataState.fieldUniqueValues![field.columnName] = uniqueVals[field.columnName!];
      });

      // Loading states
      metadataState.loadingState = MetadataLoadingState.DATA_LOADED;

      // Might want to add in default sort data by Seq_ID, from deleted reducers
      // - but maybe better to respect order of user-added CSV file and let user sort
      // if (state.data[projectAbbrev].metadata!.length > 0 &&
      //   state.data[projectAbbrev].metadata![0][SAMPLE_ID_FIELD]) {
      //   const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
      //   state.data[projectAbbrev].metadata!.sort((a, b) =>
      //     collator.compare(a[SAMPLE_ID_FIELD], b[SAMPLE_ID_FIELD]));
      // }
    },
    clearMetadata: (state, action: PayloadAction<string | undefined>) => {
      const projectAbbrev = action.payload ?? localProjectAbbrev;
      state.data[projectAbbrev] = projectMetadataInitialStateCreator(projectAbbrev);
    },
  },
});

// reducer
export default projectMetadataSlice.reducer;

export const { addMetadata, clearMetadata } = projectMetadataSlice.actions;

// selectors

export const selectProjectMetadata: (
  state: RootState,
  projectAbbrev: string | null | undefined,
) => ProjectMetadataState | null = (state, projectAbbrev) => {
  if (!projectAbbrev) return null; // should not be 0, which is fine
  return state.projectMetadataState.data[projectAbbrev!] ?? null;
};

// May want to also include per-field loading state in this selector
export const selectProjectMetadataFields = (
  state: RootState,
  projectAbbrev: string | undefined,
) => {
  if (!projectAbbrev) {
    return { fields: null, fieldUniqueValues: null, loadingState: MetadataLoadingState.IDLE };
  }
  return {
    fields: state.projectMetadataState.data[projectAbbrev]?.fields,
    fieldUniqueValues: state.projectMetadataState.data[projectAbbrev]?.fieldUniqueValues,
    loadingState: state.projectMetadataState.data[projectAbbrev]?.loadingState,
  };
};

export const selectProjectMetadataError = (state: RootState, projectAbbrev: string | undefined) => {
  if (!projectAbbrev) return null;
  return state.projectMetadataState.data[projectAbbrev]?.errorMessage;
};

// This mirrors the loading state used for server-side data;
// for a local client we expect this to be IDLE or DATA_LOADED
export const selectAwaitingProjectMetadata = (
  state: RootState,
  projectAbbrev: string | undefined,
) => {
  if (!projectAbbrev) return true;
  if (!state.projectMetadataState.data[projectAbbrev]) return true;
  const loadingState = state.projectMetadataState.data[projectAbbrev]?.loadingState;
  return (
    loadingState === MetadataLoadingState.IDLE ||
    loadingState === MetadataLoadingState.FETCH_REQUESTED ||
    loadingState === MetadataLoadingState.AWAITING_FIELDS ||
    loadingState === MetadataLoadingState.FIELDS_LOADED ||
    loadingState === MetadataLoadingState.AWAITING_DATA
  );
};

export const selectMetadataFilename = (
  state: RootState,
  projectAbbrev: string | undefined,
): string | null => {
  if (!projectAbbrev) return null;
  return state.projectMetadataState.data[projectAbbrev]?.csvFilename;
};

// Returns the field name used as the unique sample identifier for this project (Seq_ID by
// default, but may differ for a locally-uploaded CSV where the user chose another column).
export const selectIdentifierField = (
  state: RootState,
  projectAbbrev: string | undefined,
): string => {
  if (!projectAbbrev) return SAMPLE_ID_FIELD;
  return state.projectMetadataState.data[projectAbbrev]?.identifierField ?? SAMPLE_ID_FIELD;
};

