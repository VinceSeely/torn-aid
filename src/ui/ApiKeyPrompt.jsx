import { useState } from 'react';
import { Alert, Button, Stack, TextField } from '@mui/material';
import { getMyFaction, saveApiKey } from '../api/torn.js';
import { getSetting } from '../core/settings.js';

/** Key entry with a check. Shown inside any panel that needs a Torn key, so there is no hunting through Settings. */
export default function ApiKeyPrompt({ onSaved }) {
  const [value, setValue] = useState(() => getSetting('api_key'));
  const [busy, setBusy] = useState(false);

  async function save() {
    const key = value.trim();
    if (!key) return onSaved?.({ severity: 'error', text: 'Paste your Torn API key first.' }, false);
    setBusy(true);
    saveApiKey(key);
    let result;
    try {
      const { faction } = await getMyFaction(key);
      result = { severity: 'success', text: faction ? `Key works. Faction: ${faction.name}.` : 'Key works. You are not in a faction.' };
    } catch (err) {
      // Saved anyway: market prices and flights need only a Public key, which may be refused the faction lookup.
      result = { severity: 'warning', text: `Saved, but the check failed: ${err.message}` };
    }
    setBusy(false);
    onSaved?.(result, true);
  }

  return (
    <Stack spacing={1} sx={{ mb: 1 }}>
      <Alert severity="info">
        Add your Torn API key (Torn, Settings, API Keys, Public access is enough). It is stored only in this browser and sent only to api.torn.com.
      </Alert>
      <Stack direction="row" spacing={1}>
        <TextField
          size="small"
          fullWidth
          type="password"
          label="Torn API key"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
        />
        <Button variant="contained" size="small" onClick={save} disabled={busy}>Save</Button>
      </Stack>
    </Stack>
  );
}
