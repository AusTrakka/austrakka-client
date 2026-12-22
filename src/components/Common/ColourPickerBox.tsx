import { Box, TextField, Typography } from '@mui/material';
import { Theme } from '../../assets/themes/theme';
import { normaliseHex, sameColour } from '../../utilities/colourUtils';

interface ColourPickerBoxProps {
  colour?: string | null;
  setColour?: (colour: string | null) => void;
  size?: number;
  showInputElement?: boolean;
  clearable?: boolean;
  resetColour?: string;
  isEditing?: boolean;
  noColourLabel?: string;
}

export function ColourPickerBox({
  colour,
  setColour,
  size = 24,
  showInputElement = false,
  clearable = true,
  resetColour,
  isEditing = false,
  noColourLabel = 'No colour picked',
}: ColourPickerBoxProps) {
  const hasColour = Boolean(colour);
  const canEdit = isEditing && Boolean(setColour);

  const commit = (input: HTMLInputElement | HTMLTextAreaElement) => {
    const text = input.value.trim();

    if (text === '' || text === '#') {
      // Nothing to clear if it's already empty and clearing is allowed
      if (!clearable || colour) setColour?.(null);
      input.value = resetColour ?? '';
      return;
    }

    const hex = normaliseHex(text);

    if (!hex) {
      // Revert if invalid
      input.value = colour ?? '';
    } else if (!sameColour(hex, colour)) {
      setColour?.(hex);
    } else {
      // If same colour tidy formatting if needed
      input.value = hex;
    }
  };

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <Box
        title={hasColour ? colour! : 'No colour'}
        sx={{
          position: 'relative',
          flexShrink: 0,
          width: size,
          height: size,
          backgroundColor: hasColour ? colour : 'transparent',
          border: hasColour
            ? `1px solid ${Theme.PrimaryGrey200}`
            : `1px dashed ${Theme.PrimaryGrey500}`,
          borderRadius: '4px',
          overflow: 'hidden',
          cursor: canEdit ? 'pointer' : 'default',
        }}
      >
        {canEdit && (
          <input
            type="color"
            value={colour || '#000000'}
            onChange={(e) => setColour?.(e.target.value.toUpperCase())}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              opacity: 0,
              cursor: 'pointer',
            }}
          />
        )}
      </Box>

      {showInputElement &&
        (canEdit ? (
          <TextField
            key={colour ?? 'none'}
            variant="standard"
            size="small"
            placeholder="#HEX"
            defaultValue={colour ?? ''}
            onBlur={(e) => commit(e.target)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit(e.target as HTMLInputElement);
            }}
            onPaste={(e) => {
              const hex = normaliseHex(e.clipboardData.getData('text'));
              if (hex) {
                e.preventDefault();
                setColour?.(hex);
              }
            }}
            slotProps={{ htmlInput: { maxLength: 7, spellCheck: false } }}
            sx={{ width: 110 }}
          />
        ) : (
          <Typography
            variant="body2"
            color={hasColour ? Theme.PrimaryGrey900 : Theme.PrimaryGrey600}
            sx={{ width: 110 }}
          >
            {hasColour ? colour!.toUpperCase() : noColourLabel}
          </Typography>
        ))}
    </Box>
  );
}
