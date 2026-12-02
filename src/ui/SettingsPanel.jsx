import { useState } from 'react';
import { Button, Paper, Stack, TextField, Typography } from '@mui/material';
import { saveApiKey } from '../api/torn.js';
import { getSetting, setSetting } from '../core/settings.js';
import { panelSx } from './layout.js';

const FIELDS = [
  { name: 'api_key', label: 'Torn API key (Public access)', type: 'password', help: 'Stored only in this browser. Sent only to api.torn.com.' },
  { name: 'ff_key', label: 'FFScouter key (optional)', type: 'password', help: 'For fair fight estimates and target search. Sent only to ffscouter.com, in the URL, the only way it accepts keys.' },
  { name: 'capacity', label: 'Items you can carry', type: 'number', help: 'Used by the Flights panel. The travel page overrides it while you are abroad.' },
  { name: 'enemy_faction', label: 'Faction to target outside a war', type: 'text', help: 'During a ranked war the war enemy is used instead.' },
  { name: 'chain_alert_at', label: 'Chain alert at (seconds left)', type: 'number', help: 'Alerts when your chain timer falls this low. 0 turns chain alerts off.' },
  { name: 'chain_min_hits', label: 'Only alert for chains of at least (hits)', type: 'number', help: 'Short chains are ignored.' },
  { name: 'wait_limit_min', label: 'Bring medical supplies if waiting abroad over (minutes)', type: 'number', help: 'Used by the item view. Time in the air does not count.' },
  { name: 'my_faction', label: 'Your faction ID (optional)', type: 'text', help: 'Only needed if Torn will not tell us your faction from the key.' },
];

export default function SettingsPanel({ onSaved, onResetPosition }) {
  const [values, setValues] = useState(() => Object.fromEntries(FIELDS.map((f) => [f.name, String(getSetting(f.name) ?? '')])));

  function save() {
    for (const f of FIELDS) {
      const raw = values[f.name].trim();
      if (f.name === 'api_key') saveApiKey(raw);
      else if (f.name === 'capacity') { setSetting(f.name, Math.max(1, Math.floor(Number(raw)) || 5)); setSetting('capacity_set', true); }
      else if (f.name === 'chain_alert_at' || f.name === 'chain_min_hits' || f.name === 'wait_limit_min') setSetting(f.name, Math.max(0, Math.floor(Number(raw)) || 0));
      else if (f.name.endsWith('faction')) setSetting(f.name, raw.replace(/\D/g, ''));
      else setSetting(f.name, raw);
    }
    onSaved();
  }

  return (
    <Paper elevation={3} sx={panelSx}>
      <Typography variant="h6" mb={1}>Settings</Typography>
      <Stack spacing={1.5}>
        {FIELDS.map((f) => (
          <TextField
            key={f.name}
            size="small"
            type={f.type}
            label={f.label}
            helperText={f.help}
            value={values[f.name]}
            onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
          />
        ))}
        <Button variant="contained" onClick={save}>Save</Button>
        <Button size="small" onClick={onResetPosition}>Reset widget position</Button>
      </Stack>
    </Paper>
  );
}
