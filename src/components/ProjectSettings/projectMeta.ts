import type { MergeAlgorithm } from '../../constants/mergeAlgorithm';
import type { Project, ProjectField, ProjectPut } from '../../types/dtos';

export type ProjectDraft = ProjectPut & { isActive: boolean };

export type FieldSourceType = 'dataset' | 'sampleflat';

export type RowSource = FieldSourceType | 'both';

export interface ConfiguredField {
  id: string;
  fieldName: string;
  source: RowSource;
  hidden: boolean;
}

export function toProjectDraft(project: Project): ProjectDraft {
  return {
    ...toProjectPut(project),
    isActive: project.isActive,
  };
}

export function toProjectPut(project: Project): ProjectPut {
  return {
    name: project.name,
    description: project.description,
    requestingOrg: project.requestingOrg,
    dashboardName: project.dashboardName,
    label: project.label,
    mergeAlgorithm: project.mergeAlgorithm as MergeAlgorithm,
    status: project.status,
    watermarkTrees: project.watermarkTrees,
  };
}

export const SEQ_ID_FIELD = 'Seq_ID';

export const sourceLabels: Record<RowSource, string> = {
  dataset: 'Project',
  sampleflat: 'Sample',
  both: 'Both',
};

export const sourceApiNames: Record<RowSource, string> = {
  dataset: 'Source From Dataset',
  sampleflat: 'Source From Sample Record',
  both: 'Source From Both',
};

const sourceFromApi: Record<string, RowSource> = {
  'Source From Dataset': 'dataset',
  'Source From Sample Record': 'sampleflat',
  'Source From Both': 'both',
};

export function toConfiguredField(field: ProjectField): ConfiguredField {
  return {
    id: String(field.projectFieldId),
    fieldName: field.fieldName,
    source: field.fieldName === SEQ_ID_FIELD ? 'both' : sourceFromApi[field.fieldSource],
    hidden: field.hidden,
  };
}

export const readonlyFields: ReadonlyArray<keyof Project> = ['abbreviation'];

export const desiredOrderingOfEditableFields: ReadonlyArray<keyof ProjectDraft> = [
  'name',
  'description',
  'status',
  'label',
  'dashboardName',
  'mergeAlgorithm',
  'requestingOrg',
  'watermarkTrees',
];

export const readableNames: Record<string, string> = {
  abbreviation: 'Abbreviation',
  created: 'Created',
  createdBy: 'Created By',
  lastUpdated: 'Last Updated',
  lastUpdatedBy: 'Last Updated By',
  name: 'Name',
  description: 'Description',
  status: 'Status',
  label: 'Label',
  requestingOrg: 'Requesting Organisation',
  dashboardName: 'Dashboard Name',
  mergeAlgorithm: 'Merge Algorithm',
  watermarkTrees: 'Watermark Trees',
  fieldName: 'Field Name',
  source: 'Source',
  selected: 'Selected',
};

export interface FieldHelperContent {
  title: string;
  summary: string;
  items?: Array<{ label: string; detail: string }>;
}

export const fieldHelpers: Record<string, FieldHelperContent> = {
  source: {
    title: readableNames.fieldSource,
    summary: "Where this field's data comes from for the samples in this project.",
    items: [
      { label: 'Project', detail: "The data comes from the project's dataset." },
      {
        label: 'Sample',
        detail: "The data comes from the sample's organisation, or the system via analysis.",
      },
      {
        label: 'Both',
        detail:
          "Only Seq_ID uses this because it is the merge index, so its source can't be changed.",
      },
    ],
  },
  selected: {
    title: readableNames.fieldSelected,
    summary:
      "Controls whether this field is shown when the project's sample table first loads. Fields that are not selected start out hidden.",
  },
};
