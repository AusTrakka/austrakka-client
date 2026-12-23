import { Box, Card, CardActionArea, Stack, Typography } from '@mui/material';
import type { Field } from '../../../types/dtos';
import { preConfiguredReports } from '../dataSummariesMeta';

// Shortcuts component for pre-configured reports

export function Shortcuts({
  sortedFields,
  setPivotConfig,
}: {
  sortedFields: Field[];
  setPivotConfig: (config: any) => void;
}) {
  return (
    <Box>
      <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 'bold' }}>
        Shortcuts
      </Typography>
      <Stack spacing={1} sx={{ mb: 2 }}>
        {preConfiguredReports.map((report) => {
          const Icon = report.icon;

          return (
            <Card key={report.id} variant="outlined">
              <CardActionArea
                onClick={() => setPivotConfig(report.getConfig(sortedFields))}
                sx={{ p: 1.5 }}
              >
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                  <Icon fontSize="small" color="primary" />
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {report.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      {report.description}
                    </Typography>
                  </Box>
                </Stack>
              </CardActionArea>
            </Card>
          );
        })}
      </Stack>
    </Box>
  );
}
