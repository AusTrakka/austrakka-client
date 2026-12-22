import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import { Box, Fab, type SxProps } from '@mui/material';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Theme } from '../../assets/themes/theme';

interface ScrollMoreHintProps {
  children: ReactNode;
  scrollerSelector?: string;
  remeasureKey?: string | number | boolean;
  bottomOffset?: number;
  scrollStep?: number;
  sx?: SxProps;
}

const DATATABLE_SCROLLER = '.p-datatable-wrapper, .p-datatable-table-container';

export function ScrollMoreHint({
  children,
  scrollerSelector = DATATABLE_SCROLLER,
  remeasureKey,
  bottomOffset = 12,
  sx,
}: ScrollMoreHintProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);

  const getScroller = useCallback(
    () => containerRef.current?.querySelector<HTMLElement>(scrollerSelector) ?? null,
    [scrollerSelector],
  );

  const measure = useCallback(() => {
    const el = getScroller();
    setHasMoreBelow(el ? el.scrollHeight - el.scrollTop - el.clientHeight > 1 : false);
  }, [getScroller]);

  // Re-measure when the scroller changes, and whenever its size or content height changes
  // biome-ignore lint/correctness/useExhaustiveDependencies: The effect intentionally depends on getScroller, measure, and remeasureKey
  useEffect(() => {
    measure();
    const el = getScroller();
    if (!el) return;

    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [getScroller, measure, remeasureKey]);

  return (
    <Box
      ref={containerRef}
      onScrollCapture={measure}
      sx={[{ position: 'relative' }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      {children}

      {hasMoreBelow && (
        <Fab
          size="small"
          aria-label="Scroll for more"
          onClick={() => {
            const el = getScroller();
            el?.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
          }}
          sx={{
            position: 'absolute',
            bottom: bottomOffset,
            right: '12px',
            width: 28,
            height: 28,
            minHeight: 0,
            backgroundColor: 'white',
            color: Theme.PrimaryGrey800,
          }}
        >
          <KeyboardArrowDownIcon fontSize="small" />
        </Fab>
      )}
    </Box>
  );
}
