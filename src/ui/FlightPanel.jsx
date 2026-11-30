import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Paper,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { getForeignStock } from '../api/yata.js';
import { getMarketPrices } from '../api/torn.js';
import { getStored, setStored } from '../core/gm.js';
import { COUNTRIES } from '../data/countries.js';
import { rankStock } from '../planner/rank.js';

// Placeholder until it can be read from the player's travel setup. Editable in settings.
const DEFAULT_CAPACITY = 35;

const NO_PRICES = {};

const fmt = (n) => (n === null || n === undefined ? '—' : Math.round(n).toLocaleString());

function formatAge(unixSeconds) {
  if (!unixSeconds) return 'unknown';
  const minutes = Math.max(0, Math.round((Date.now() / 1000 - unixSeconds) / 60));
  return minutes < 1 ? 'just now' : `${minutes} min ago`;
}

export default function FlightPanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [prices, setPrices] = useState(null);
  const [priceError, setPriceError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [country, setCountry] = useState(Object.keys(COUNTRIES)[0]);
  const [apiKey, setApiKey] = useState(() => getStored('api_key', ''));
  const [capacity, setCapacity] = useState(() => getStored('capacity', DEFAULT_CAPACITY));
  const [settingsOpen, setSettingsOpen] = useState(() => !getStored('api_key', ''));

  async function load(key = apiKey) {
    setLoading(true);
    setError(null);
    setPriceError(null);
    const [stock, market] = await Promise.allSettled([getForeignStock(), getMarketPrices(key)]);
    if (stock.status === 'fulfilled') setData(stock.value);
    else setError(stock.reason.message);
    if (market.status === 'fulfilled') {
      setPrices(market.value);
      if (market.value.stale) setPriceError(`Using cached prices: ${market.value.error}`);
    } else {
      setPriceError(market.reason.message);
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  function saveSettings() {
    const key = apiKey.trim();
    const cap = Math.max(1, Math.floor(Number(capacity)) || DEFAULT_CAPACITY);
    setApiKey(key);
    setCapacity(cap);
    setStored('api_key', key);
    setStored('capacity', cap);
    setSettingsOpen(false);
    load(key);
  }

  const marketPrices = prices?.prices ?? NO_PRICES;

  const countryData = data?.countries?.[country];

  const rows = useMemo(
    () => (countryData ? rankStock(countryData.stocks, { capacity, marketPrices }) : []),
    [countryData, capacity, marketPrices],
  );

  return (
    <Paper elevation={3} sx={{ p: 2, width: 480, maxHeight: '80vh', overflow: 'auto' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
        <Typography variant="h6">Flight inventory</Typography>
        <Stack direction="row" spacing={1}>
          <Button size="small" onClick={() => setSettingsOpen((open) => !open)}>
            Settings
          </Button>
          <Button size="small" onClick={() => load()} disabled={loading}>
            {loading ? <CircularProgress size={16} /> : 'Refresh'}
          </Button>
        </Stack>
      </Stack>

      <Collapse in={settingsOpen}>
        <Stack spacing={1} sx={{ mb: 1 }}>
          <TextField
            size="small"
            type="password"
            label="Torn API key (Public access)"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            helperText="Stored only in this browser. Sent only to api.torn.com for item market values."
          />
          <TextField
            size="small"
            type="number"
            label="Items you can carry"
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            inputProps={{ min: 1 }}
          />
          <Button variant="contained" size="small" onClick={saveSettings}>
            Save
          </Button>
        </Stack>
      </Collapse>

      {data?.stale && (
        <Alert severity="warning" sx={{ mb: 1 }}>
          YATA is unavailable. Showing cached data.
        </Alert>
      )}
      {error && !data && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
      {priceError && <Alert severity="info" sx={{ mb: 1 }}>{priceError}</Alert>}

      <Tabs
        value={country}
        onChange={(_, value) => setCountry(value)}
        variant="scrollable"
        scrollButtons="auto"
      >
        {Object.entries(COUNTRIES).map(([key, name]) => (
          <Tab key={key} value={key} label={name} />
        ))}
      </Tabs>

      {countryData && (
        <Chip size="small" sx={{ mt: 1, mb: 1 }} label={`Stock updated ${formatAge(countryData.update)}`} />
      )}

      {rows.length === 0 && countryData && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {prices
            ? 'None of the items here have a market value.'
            : 'No ranked items yet. Market prices are needed to estimate profit.'}
        </Typography>
      )}

      {rows.length > 0 && (
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Item</TableCell>
              <TableCell align="right">Units</TableCell>
              <TableCell align="right">Cost</TableCell>
              <TableCell align="right">Market</TableCell>
              <TableCell align="right">Est. profit</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>{row.name}</TableCell>
                <TableCell align="right">{fmt(row.units)}</TableCell>
                <TableCell align="right">{fmt(row.cost)}</TableCell>
                <TableCell align="right">{fmt(row.market)}</TableCell>
                <TableCell align="right">{fmt(row.profit)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Paper>
  );
}
