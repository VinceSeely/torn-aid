import { useState } from 'react';
import { Button, Chip, Stack, Typography } from '@mui/material';

/** "Ignoring N items": opens a list of them, each can be brought back. Nothing is shown when none are ignored. */
export default function IgnoredList({ ignored, onRestore, onRestoreAll }) {
  const [open, setOpen] = useState(false);
  const entries = Object.entries(ignored);
  if (entries.length === 0) return null;
  return (
    <Stack spacing={0.75} sx={{ mb: 1 }}>
      <Stack direction="row" spacing={1} alignItems="center">
        <Chip size="small" variant="outlined" label={`Ignoring ${entries.length} ${entries.length === 1 ? 'item' : 'items'} ${open ? '▴' : '▾'}`} onClick={() => setOpen((o) => !o)} />
        {open && <Button size="small" onClick={onRestoreAll}>Restore all</Button>}
      </Stack>
      {open && (
        <>
          <Stack direction="row" useFlexGap flexWrap="wrap" spacing={0.75}>
            {entries.map(([id, name]) => (
              <Chip key={id} size="small" label={name} onDelete={() => onRestore(id)} title="Remove from the ignore list" />
            ))}
          </Stack>
          <Typography variant="caption" color="text.secondary">Ignored items are hidden from the stock list and left out of route plans.</Typography>
        </>
      )}
    </Stack>
  );
}
