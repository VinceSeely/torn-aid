import { useState } from 'react';
import { Button, Chip, Stack, Typography } from '@mui/material';
import ItemImage from './ItemImage.jsx';

/**
 * The flight exclusion list: items the player has left out of the stock list and route plans. Opens to one row per
 * item with a plain Add back button (and Add all back), so nothing excluded is ever stuck out of reach. Nothing is
 * shown when the list is empty, unless `showEmpty` (Settings) wants to say so.
 */
export default function IgnoredList({ ignored, onRestore, onRestoreAll, defaultOpen = false, showEmpty = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const entries = Object.entries(ignored);
  if (entries.length === 0) {
    return showEmpty ? <Typography variant="body2" color="text.secondary">Nothing is excluded from flights.</Typography> : null;
  }
  return (
    <Stack spacing={0.75} sx={{ mb: 1 }}>
      <Stack direction="row" spacing={1} alignItems="center">
        <Chip size="small" variant="outlined" onClick={() => setOpen((o) => !o)}
          label={`Excluded items (${entries.length}) ${open ? '▴' : '▾'}`} title="Show the items you have left out" />
        {open && <Button size="small" onClick={onRestoreAll}>Add all back</Button>}
      </Stack>
      {open && (
        <>
          {entries.map(([id, name]) => (
            <Stack key={id} direction="row" spacing={1} alignItems="center">
              <ItemImage id={id} name={name} size={24} />
              <Typography variant="body2" sx={{ flex: 1, minWidth: 0, wordBreak: 'break-word' }}>{name}</Typography>
              <Button size="small" variant="outlined" onClick={() => onRestore(id)} aria-label={`Add ${name} back`}>Add back</Button>
            </Stack>
          ))}
          <Typography variant="caption" color="text.secondary">
            Excluded items are hidden from the stock list and left out of route plans until you add them back.
          </Typography>
        </>
      )}
    </Stack>
  );
}
