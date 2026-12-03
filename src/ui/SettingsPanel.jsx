import { useState } from 'react';
import { Button, IconButton, InputAdornment, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { saveApiKey } from '../api/torn.js';
import { VERSION } from '../core/version.js';
import { defaultOf, getSetting, setSetting } from '../core/settings.js';
import { restoreItem } from '../planner/ignore.js';
import IgnoredList from './IgnoredList.jsx';
import { panelSx } from './layout.js';

const FIELDS = [
  { name: 'api_key', label: 'Torn API key (Public access)', type: 'password', help: 'Stored only in this browser. Sent only to api.torn.com.' },
  { name: 'ff_key', label: 'FFScouter key (optional)', type: 'password', help: 'For fair fight estimates and target search. Sent only to ffscouter.com, in the URL, the only way it accepts keys.' },
  { name: 'capacity', resettable: true, label: 'Items you can carry', type: 'number', help: 'Used by the Flights panel. The travel page overrides it while you are abroad.' },
  { name: 'enemy_faction', resettable: true, label: 'Faction to target outside a war', type: 'text', help: 'During a ranked war the war enemy is used instead.' },
  { name: 'chain_alert_at', resettable: true, label: 'Chain alert at (seconds left)', type: 'number', help: 'Alerts when your chain timer falls this low. 0 turns chain alerts off.' },
  { name: 'chain_min_hits', resettable: true, label: 'Only alert for chains of at least (hits)', type: 'number', help: 'Short chains are ignored.' },
  { name: 'wait_limit_min', resettable: true, label: 'Bring medical supplies if waiting abroad over (minutes)', type: 'number', help: 'Used by the item view. Time in the air does not count.' },
  { name: 'my_faction', resettable: true, label: 'Your faction ID (optional)', type: 'text', help: 'Only needed if Torn will not tell us your faction from the key.' },
];

export default function SettingsPanel({ onSaved, onResetPosition }) {
  const [values, setValues] = useState(() => Object.fromEntries(FIELDS.map((f) => [f.name, String(getSetting(f.name) ?? '')])));
  const [excluded, setExcluded] = useState(() => getSetting('ignored_items'));
  const saveExcluded = (next) => { setExcluded(next); setSetting('ignored_items', next); };
  const [tabStyle, setTabStyle] = useState(() => getSetting('tab_style'));
  const [carryReset, setCarryReset] = useState(false); // the carry is being put back to "not set by me"

  // A field can be put back when it differs from its default (the carry also when it was typed in, even if it is 5).
  const canReset = (f) => f.resettable && (values[f.name] !== String(defaultOf(f.name) ?? '') || (f.name === 'capacity' && getSetting('capacity_set') && !carryReset));
  function reset(f) {
    setValues((v) => ({ ...v, [f.name]: String(defaultOf(f.name) ?? '') }));
    if (f.name === 'capacity') setCarryReset(true);
  }

  function save() {
    setSetting('tab_style', tabStyle);
    for (const f of FIELDS) {
      const raw = values[f.name].trim();
      if (f.name === 'api_key') saveApiKey(raw);
      else if (f.name === 'capacity') {
        const next = Math.max(1, Math.floor(Number(raw)) || 15);
        // Only a number the player changed counts as theirs; saving other settings must not mark the carry as set.
        if (carryReset) { setSetting(f.name, next); setSetting('capacity_set', false); }
        else if (next !== Number(getSetting('capacity'))) { setSetting(f.name, next); setSetting('capacity_set', true); }
      }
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
            onChange={(e) => { setValues((v) => ({ ...v, [f.name]: e.target.value })); if (f.name === 'capacity') setCarryReset(false); }}
            InputProps={canReset(f) ? {
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton size="small" edge="end" onClick={() => reset(f)} title={`Reset to ${defaultOf(f.name) === '' ? 'empty' : f.name === 'capacity' ? 'what the app works out (the travel page, your perks, or the base 15)' : defaultOf(f.name)}`} aria-label={`Reset ${f.label}`}>
                    ↺
                  </IconButton>
                </InputAdornment>
              ),
            } : undefined}
          />
        ))}
        <TextField size="small" select label="Tab buttons" value={tabStyle} onChange={(e) => setTabStyle(e.target.value)}
          helperText="Auto uses icons on a phone or in Torn PDA, and labels on a wider screen.">
          <MenuItem value="auto">Auto</MenuItem>
          <MenuItem value="icons">Icons only</MenuItem>
          <MenuItem value="text">Icons and labels</MenuItem>
        </TextField>
        <Typography variant="subtitle2">Items excluded from flights</Typography>
        <IgnoredList ignored={excluded} defaultOpen showEmpty onRestore={(id) => saveExcluded(restoreItem(excluded, id))} onRestoreAll={() => saveExcluded({})} />
        <Button variant="contained" onClick={save}>Save</Button>
        <Button size="small" onClick={onResetPosition}>Reset widget position</Button>
        <Typography variant="caption" color="text.secondary">Torn Aid version {VERSION}</Typography>
      </Stack>
    </Paper>
  );
}
