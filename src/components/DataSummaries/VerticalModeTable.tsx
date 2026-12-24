import { Column } from 'primereact/column';
import { ColumnGroup } from 'primereact/columngroup';
import { DataTable } from 'primereact/datatable';
import { Row } from 'primereact/row';
import { type ReactNode, useMemo, useRef } from 'react';
import sortIcon from '../TableComponents/SortIcon';
import type { SortState } from './dataSummariesMeta';
import {
  AGG_TYPE_LABELS,
  type AggregationType,
  type PivotConfig,
  TOTAL_FIELD,
} from './dataSummariesMeta';
import { PivotCell } from './PivotCell';

interface VerticalModeTableProps {
  verticalTableRows: Record<string, unknown>[];
  verticalColumnTotals: Record<string, number | string>;
  verticalAggregationColumns: AggregationType[];
  pivotConfig: PivotConfig;
  fieldLabelByKey: Record<string, string>;
  headerControls: ReactNode;
  emptyStateMessage: ReactNode;
  shouldShowTable: boolean;
  sort: SortState | null;
  setSort: (sort: SortState | null) => void;
}

function VerticalModeTable({
  verticalTableRows,
  verticalColumnTotals,
  verticalAggregationColumns,
  pivotConfig,
  fieldLabelByKey,
  headerControls,
  emptyStateMessage,
  shouldShowTable,
  sort,
  setSort,
}: VerticalModeTableProps) {
  const tableRef = useRef<DataTable<Record<string, unknown>[]>>(null);

  // Key needs to be updated when any configuration or underlying data changes
  const tableKey = useMemo(() => `vertical_${JSON.stringify(pivotConfig)}`, [pivotConfig]);

  return (
    <DataTable
      key={tableKey}
      ref={tableRef}
      value={shouldShowTable ? verticalTableRows : []}
      lazy
      sortField={sort?.key}
      sortOrder={sort?.order}
      removableSort
      sortIcon={sortIcon}
      onSort={(e) =>
        setSort(e.sortOrder ? { key: e.sortField, order: e.sortOrder as 1 | -1 } : null)
      }
      size="small"
      className="my-flexible-table"
      scrollable
      showGridlines
      scrollHeight="flex"
      rowGroupMode="rowspan"
      groupRowsBy={pivotConfig.groupByFields.length > 0 ? pivotConfig.groupByFields[0] : 'field'}
      emptyMessage={emptyStateMessage}
      header={headerControls}
      headerColumnGroup={
        <ColumnGroup>
          <Row>
            <Column
              header="Field"
              field="field"
              className="flexible-column"
              bodyClassName="value-cells"
              sortable
            />
            {pivotConfig.groupByFields.map((col) => (
              <Column
                field={col}
                key={col}
                header={fieldLabelByKey[col] ?? col}
                className="flexible-column"
                bodyClassName="value-cells"
                sortable
              />
            ))}
            <Column
              field={TOTAL_FIELD}
              header="Total records"
              className="flexible-column"
              bodyClassName="value-cells"
              sortable
            />
            {verticalAggregationColumns.map((agg) => (
              <Column
                field={agg}
                key={agg}
                header={AGG_TYPE_LABELS[agg]}
                className="flexible-column"
                bodyClassName="value-cells"
                sortable
              />
            ))}
          </Row>
        </ColumnGroup>
      }
      footerColumnGroup={
        pivotConfig.showTotalCountFooter ? (
          <ColumnGroup>
            <Row>
              <Column
                footer="Total (distinct)"
                colSpan={1 + pivotConfig.groupByFields.length}
                footerStyle={{ fontWeight: 'bold' }}
                className="flexible-column"
              />
              {/* Overall total of record counts */}
              <Column
                footer={verticalColumnTotals[TOTAL_FIELD] ?? 0}
                footerStyle={{ fontWeight: 'bold' }}
                className="flexible-column"
              />
              {/* Totals for each aggregation column */}
              {verticalAggregationColumns.map((agg) => (
                <Column
                  key={agg}
                  footer={'—'}
                  footerStyle={{ fontWeight: 'bold' }}
                  className="flexible-column"
                />
              ))}
            </Row>
          </ColumnGroup>
        ) : null
      }
    >
      <Column field="field" className="flexible-column" bodyClassName="value-cells" sortable />
      {pivotConfig.groupByFields.map((col) => (
        <Column
          key={col}
          field={col}
          className="flexible-column"
          bodyClassName="value-cells"
          sortable
        />
      ))}
      <Column
        field={TOTAL_FIELD}
        className="flexible-column"
        bodyClassName="value-cells"
        sortable
        body={(rowData: Record<string, unknown>) => (
          <PivotCell
            value={rowData[TOTAL_FIELD] as ReactNode}
            percentage={rowData[`${TOTAL_FIELD}__pct`] as number | string | null}
            showPercentage={pivotConfig.showRelativePercentages}
          />
        )}
      />
      {verticalAggregationColumns.map((agg) => (
        <Column
          key={agg}
          field={agg}
          className="flexible-column"
          bodyClassName="value-cells"
          sortable
          body={(rowData: Record<string, unknown>) => (
            <PivotCell
              value={rowData[agg] as ReactNode}
              percentage={rowData[`${agg}__pct`] as number | string | null}
              showPercentage={pivotConfig.showRelativePercentages}
            />
          )}
        />
      ))}
    </DataTable>
  );
}

export default VerticalModeTable;
