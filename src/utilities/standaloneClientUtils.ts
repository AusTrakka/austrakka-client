import { SAMPLE_ID_FIELD } from '../constants/metadataConsts';
import { typeCodes, UNIQUE_VALUE_THRESHOLD } from '../constants/standaloneClientConstants';
import type { DeducedField } from '../types/dtos';
import type { Sample } from '../types/sample.interface';

// Special handling for the chosen identifier field (defaults to Seq_ID, but the user may
// designate a different column from their CSV as the primary identifier)
function makeIdentifierFieldObject(identifierFieldName: string): DeducedField {
  return {
    columnName: identifierFieldName,
    primitiveType: 'string',
    metaDataColumnTypeName: 'string',
    metaDataColumnValidValues: null,
    canVisualise: false,
    columnOrder: 0,
    displayedFieldType: 'Free text',
    fieldTypeSource: 'Primary ID',
    geoField: false,
  };
}

function makeDeducedField(
  data: Sample[],
  fieldName: string,
  idx: number = 0,
  identifierFieldName: string = SAMPLE_ID_FIELD,
): DeducedField {
  if (fieldName === identifierFieldName) {
    return makeIdentifierFieldObject(identifierFieldName);
  }
  const typeCode = deduceFieldType(data, fieldName);
  const [primitiveType, canVisualise, geoField, displayedType] = typeCodes[typeCode];
  const metaDataColumnValidValues =
    typeCode === 'N' || typeCode === 'G' ? getUniqueValuesArray(data, fieldName) : null;
  return {
    columnName: fieldName,
    primitiveType,
    metaDataColumnTypeName: primitiveType,
    metaDataColumnValidValues,
    canVisualise,
    columnOrder: idx,
    displayedFieldType: displayedType,
    fieldTypeSource: 'Deduced',
    geoField,
  };
}

function makeField(
  data: Sample[],
  fieldName: string,
  idx: number,
  typeCode: string,
  identifierFieldName: string = SAMPLE_ID_FIELD,
) {
  if (fieldName === identifierFieldName) {
    // TODO if identifier field, warn if weird type code; we are ignoring it
    return makeIdentifierFieldObject(identifierFieldName);
  }
  if (typeCode in typeCodes) {
    const [primitiveType, canVisualise, geoField, displayedType] = typeCodes[typeCode];
    const metaDataColumnValidValues =
      typeCode === 'N' || typeCode === 'G' ? getUniqueValuesArray(data, fieldName) : null;
    return {
      columnName: fieldName,
      primitiveType,
      metaDataColumnTypeName: primitiveType,
      metaDataColumnValidValues,
      canVisualise,
      columnOrder: idx,
      displayedFieldType: displayedType,
      fieldTypeSource: 'Header',
      geoField,
    };
  }
  // TODO should be user-facing error message
  // console.error(`Ignoring unknown type code ${typeCode} on field ${fieldName}`);
  return makeDeducedField(data, fieldName, idx);
}

// Note this function is not pure; the original data is modified
export function buildFieldListAndUpdateData(
  data: Sample[],
  fieldNames: string[],
  identifierFieldName: string = SAMPLE_ID_FIELD,
): DeducedField[] {
  const fieldTypePattern = /^(\w+):(\w)$/;
  const fields: DeducedField[] = [];
  const renamedFields: [string, string][] = [];
  fieldNames.forEach((fieldName, idx) => {
    const fieldTypeMatch = fieldName.match(fieldTypePattern);
    if (fieldTypeMatch) {
      const [_wholeName, newFieldName, typeCode] = fieldTypeMatch;
      fields.push(makeField(data, newFieldName, idx, typeCode, identifierFieldName));
      renamedFields.push([fieldName, newFieldName]);
    } else {
      // No pattern match; no type code
      if (fieldName === identifierFieldName) {
        fields.push(makeIdentifierFieldObject(identifierFieldName));
      } else {
        // For now defaulting to a visualisable string field if no type hint
        fields.push(makeDeducedField(data, fieldName, idx, identifierFieldName));
      }
    }
  });
  if (renamedFields.length > 0) {
    // This changes data in-place
    data.forEach((sample) => {
      renamedFields.forEach(([oldFieldName, newFieldName]) => {
        const value = sample[oldFieldName];
        delete sample[oldFieldName];
        sample[newFieldName] = value;
      });
    });
  }

  return fields;
}

function deduceFieldType(data: Sample[], fieldName: string): string {
  let isNumeric = true;
  let isDate = true;
  for (let i = 0; i < data.length; i++) {
    const value = data[i][fieldName];
    if (value === null || value === undefined || value === '') {
      continue; // skip null/undefined/empty values
    }
    // Check for numeric
    if (isNumeric && Number.isNaN(Number(value))) {
      isNumeric = false;
    }
    // Check for date (ISO 8601 format)
    if (isDate && Number.isNaN(Date.parse(value))) {
      // TODO check, risky if American dates?
      isDate = false;
    }
    // Early exit if both are false
    if (!isNumeric && !isDate) {
      break;
    }
  }
  if (isNumeric) return 'Q'; // Quantitative
  if (isDate) return 'T'; // Temporal
  if (countUniqueValues(data, fieldName) <= UNIQUE_VALUE_THRESHOLD) return 'N'; // Nominal
  return 'X'; // Free-text; do not try to visualise as categorical
}

function countUniqueValues(data: Sample[], fieldName: string): number {
  return getUniqueValuesArray(data, fieldName).length;
}

export function getUniqueValuesArray(data: Sample[], fieldName: string): string[] {
  const uniqueValues = new Set<string>();
  data.forEach((sample) => {
    const value = sample[fieldName];
    if (value !== null && value !== undefined && value !== '') {
      uniqueValues.add(String(value));
    }
  });
  return Array.from(uniqueValues).sort();
}

// Returns false if any non-empty value in the column cannot be parsed as a number
export function canParseColumnAsNumeric(data: Sample[], fieldName: string): boolean {
  for (let i = 0; i < data.length; i++) {
    const value = data[i][fieldName];
    if (value === null || value === undefined || value === '') {
      continue; // skip null/undefined/empty values
    }
    if (Number.isNaN(Number(value))) {
      return false;
    }
  }
  return true;
}

// Returns false if any non-empty value in the column cannot be parsed as a date
export function canParseColumnAsDate(data: Sample[], fieldName: string): boolean {
  for (let i = 0; i < data.length; i++) {
    const value = data[i][fieldName];
    if (value === null || value === undefined || value === '') {
      continue; // skip null/undefined/empty values
    }
    // TODO check, risky if American dates? (mirrors deduceFieldType)
    if (Number.isNaN(Date.parse(value))) {
      return false;
    }
  }
  return true;
}
