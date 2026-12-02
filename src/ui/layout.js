// Sizes shared by every panel, so the widget fits whatever window Torn is open in.
// Width: at most 480 px, never wider than the window less a 16 px margin each side.
// Height: panels stop short of the top of the window (leaving room for the button row, war bar and chain strip
// under them) and scroll inside themselves. dvh follows the visible area on phones, where the address bar moves.
const WIDTH = 'min(480px, calc(100vw - 32px))';

export const panelSx = {
  p: 2,
  width: WIDTH,
  maxWidth: '100%',
  boxSizing: 'border-box',
  maxHeight: 'calc(100dvh - 200px)',
  overflow: 'auto',
  // Narrow windows: tighter tables and smaller text so every column stays visible.
  '@media (max-width: 520px)': {
    p: 1.5,
    '& .MuiTableCell-root': { px: 0.5, py: 0.5, fontSize: '0.75rem' },
    '& .MuiChip-root': { fontSize: '0.7rem' },
    '& .MuiButton-root': { minWidth: 0, px: 1 },
    '& .MuiTypography-h6': { fontSize: '1rem' },
  },
};

export const stripSx = { p: 1, width: WIDTH, maxWidth: '100%', boxSizing: 'border-box' };

// Keeps table cells centred on one line and apart from each other, whatever the host page's own table styles do
// (Torn's CSS otherwise let the item name and its numbers drift apart, and numbers run together).
export const tableSx = {
  '& .MuiTableCell-root': { verticalAlign: 'middle', px: 1, py: 0.75 },
  '& .MuiTableCell-alignRight': { whiteSpace: 'nowrap' },
};
