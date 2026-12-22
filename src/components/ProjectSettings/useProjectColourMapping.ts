import { useMemo } from 'react';
import {
  selectProjectColourScheme,
  selectProjectMetadata,
  selectProjectMetadataFields,
} from '../../app/projectMetadataSlice';
import { useAppSelector } from '../../app/store';
import type { ProjectFieldColours, ProjectViewField } from '../../types/dtos';

export interface ProjectColourData {
  schemeOn: boolean;
  scheme: ProjectFieldColours[] | null;
  viewFields: ProjectViewField[] | null | undefined;
  ready: boolean;
}

export function useProjectColourData(projectAbbrev: string | undefined): ProjectColourData {
  const schemeOn = useAppSelector(
    (s) => selectProjectMetadata(s, projectAbbrev)?.useCustomColourScheme ?? false,
  );
  const scheme = useAppSelector((s) => selectProjectColourScheme(s, projectAbbrev));
  const { fields } = useAppSelector((s) => selectProjectMetadataFields(s, projectAbbrev));

  return useMemo(
    () => ({
      schemeOn,
      scheme,
      viewFields: fields,
      ready: !schemeOn || (scheme !== null && fields != null),
    }),
    [schemeOn, scheme, fields],
  );
}
