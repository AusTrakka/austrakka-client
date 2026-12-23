import { Close, SimCardDownload } from '@mui/icons-material';
import { Alert, AlertTitle, Dialog, IconButton, Tooltip } from '@mui/material';
import { useState } from 'react';
import streamSaver from 'streamsaver';
import LoadingState from '../../constants/loadingState';
import { estimateCSVSize, generateCSVStream } from '../../utilities/exportUtils';
import { generateFilename } from '../../utilities/fileUtils';

// Do not recalculate CSV data when filters are reapplied or removed
// This will only be effective so long as the export filename is not changed
interface ExportTableDataProps {
  dataToExport: any[] | (() => any[]);
  disabled: boolean;
  fileNamePrefix: string;
  headers?: string[];
  formatFields?: boolean;
}

function ExportTableData(props: ExportTableDataProps) {
  const { dataToExport, disabled, fileNamePrefix, headers, formatFields = true } = props;
  const [exportCSVStatus, setExportCSVStatus] = useState<LoadingState>(LoadingState.IDLE);

  const exportData = async () => {
    setExportCSVStatus(LoadingState.LOADING);

    try {
      const data = typeof dataToExport === 'function' ? dataToExport() : dataToExport;

      if (data.length === 0) {
        setExportCSVStatus(LoadingState.IDLE);
        return;
      }
      const fileName = generateFilename(fileNamePrefix);
      const filesize = estimateCSVSize(data, formatFields);
      const fileStream = streamSaver.createWriteStream(`${fileName}.csv`, {
        size: filesize,
      });

      const readable = generateCSVStream(data, formatFields, headers); // ReadableStream<Uint8Array>

      await readable.pipeTo(fileStream);
      setExportCSVStatus(LoadingState.IDLE);
    } catch (_error) {
      setExportCSVStatus(LoadingState.ERROR);
    }
  };

  const handleDialogClose = () => {
    setExportCSVStatus(LoadingState.IDLE);
  };

  return (
    <>
      <Dialog onClose={handleDialogClose} open={exportCSVStatus === LoadingState.ERROR}>
        <Alert severity="error" sx={{ padding: 3 }}>
          <IconButton
            aria-label="close"
            onClick={handleDialogClose}
            sx={{ position: 'absolute', right: 8, top: 8 }}
          >
            <Close />
          </IconButton>
          <AlertTitle sx={{ paddingBottom: 1 }}>
            <strong>Your data could not be exported to CSV.</strong>
          </AlertTitle>
          There has been an error exporting your data to CSV.
          <br />
          Please try again later, or contact the {import.meta.env.VITE_BRANDING_NAME} team.
        </Alert>
      </Dialog>
      <Tooltip title="Export to CSV" placement="top" arrow>
        <span>
          <IconButton
            onClick={() => {
              exportData();
            }}
            disabled={
              disabled ||
              exportCSVStatus === LoadingState.LOADING ||
              (Array.isArray(dataToExport) && dataToExport.length === 0)
            }
            color={disabled ? 'secondary' : 'default'}
          >
            <SimCardDownload />
          </IconButton>
        </span>
      </Tooltip>
    </>
  );
}

ExportTableData.defaultProps = {
  headers: undefined,
};
export default ExportTableData;
