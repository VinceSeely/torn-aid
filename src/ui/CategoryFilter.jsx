import { Chip, Stack } from '@mui/material';
import { CATEGORIES } from '../planner/categories.js';

/** Item type buttons. Pick any number; none picked shows everything. */
export default function CategoryFilter({ selected, onChange, disabled = false }) {
  function toggle(key) {
    onChange(selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key]);
  }
  return (
    <Stack direction="row" useFlexGap flexWrap="wrap" spacing={0.75} sx={{ mb: 1 }}>
      <Chip size="small" label="All" color={selected.length === 0 ? 'primary' : 'default'} variant={selected.length === 0 ? 'filled' : 'outlined'}
        onClick={() => onChange([])} disabled={disabled} />
      {CATEGORIES.map((c) => (
        <Chip key={c.key} size="small" label={c.label} disabled={disabled}
          color={selected.includes(c.key) ? 'primary' : 'default'} variant={selected.includes(c.key) ? 'filled' : 'outlined'}
          onClick={() => toggle(c.key)} />
      ))}
    </Stack>
  );
}
