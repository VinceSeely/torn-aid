import { Button, Stack, TextField } from '@mui/material';
import { setSetting } from '../core/settings.js';

const toNumber = (text) => {
  const n = Number(text);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * The player's own fair fight range, saved between visits. Empty means no limit. `range` is { min, max } as numbers;
 * the fields keep what was typed, so a half-typed "2." is not rewritten under the cursor.
 */
export default function FfFilter({ range, onChange, children }) {
  function change(name, text) {
    const next = { ...range, [name]: text };
    setSetting(`ff_${name}`, toNumber(text));
    onChange(next);
  }
  return (
    <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap" sx={{ mb: 1 }}>
      <TextField size="small" label="Min FF" type="number" value={range.min || ''} sx={{ width: 90 }}
        inputProps={{ min: 0, step: 0.1 }} onChange={(e) => change('min', e.target.value)} />
      <TextField size="small" label="Max FF" type="number" value={range.max || ''} sx={{ width: 90 }}
        inputProps={{ min: 0, step: 0.1 }} onChange={(e) => change('max', e.target.value)} />
      {(range.min || range.max) && (
        <Button size="small" onClick={() => { setSetting('ff_min', 0); setSetting('ff_max', 0); onChange({ min: 0, max: 0 }); }} title="Remove the fair fight limits">
          ↺ Clear
        </Button>
      )}
      {children}
    </Stack>
  );
}

export const readRange = (get) => ({ min: toNumber(get('ff_min')), max: toNumber(get('ff_max')) });

/** The range as numbers, ready for filterByFF. */
export const numericRange = (range) => ({ min: toNumber(range.min), max: toNumber(range.max) });
