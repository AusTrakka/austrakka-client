import { InfoOutlined } from '@mui/icons-material';
import { Box, IconButton, Popover, Stack, Typography } from '@mui/material';
import { useState } from 'react';
import type { FieldHelperContent } from './projectMeta';

interface ColumnHeaderInfoProps {
  label: string;
  helper: FieldHelperContent;
  centered?: boolean;
}

export default function ColumnHeaderInfo({
  label,
  helper,
  centered = false,
}: ColumnHeaderInfoProps) {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: centered ? 'center' : 'flex-start',
        gap: 0.5,
        width: centered ? '100%' : 'auto',
      }}
    >
      <span>{label}</span>
      <IconButton
        size="small"
        aria-label={`More info about ${label}`}
        onClick={(e) => {
          e.stopPropagation();
          setAnchorEl(e.currentTarget);
        }}
        sx={{ p: 0.25 }}
      >
        <InfoOutlined color="secondary" sx={{ fontSize: '1rem' }} />
      </IconButton>

      <Popover
        open={Boolean(anchorEl)}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{
          paper: {
            sx: { p: 2, maxWidth: 320, boxShadow: 3, borderRadius: 2, bgcolor: 'background.paper' },
          },
        }}
      >
        <Stack spacing={1}>
          <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
            {label}
          </Typography>
          <Typography variant="body2">{helper.summary}</Typography>
          {helper.items?.map((item) => (
            <Typography key={item.label} variant="body2">
              <strong>• {item.label}:</strong> {item.detail}
            </Typography>
          ))}
        </Stack>
      </Popover>
    </Box>
  );
}
