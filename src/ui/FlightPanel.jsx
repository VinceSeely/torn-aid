import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Stack,
  Tab,
  ToggleButton,
  ToggleButtonGroup,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  Typography,
} from '@mui/material';
import { getForeignStock } from '../api/yata.js';
import { getMarketPrices } from '../api/torn.js';
import { getSetting, setSetting } from '../core/settings.js';
import ApiKeyPrompt from './ApiKeyPrompt.jsx';
import CategoryFilter from './CategoryFilter.jsx';
import ItemImage from './ItemImage.jsx';
import PlanTab from './PlanTab.jsx';
import { COUNTRIES } from '../data/countries.js';
import { filterByCategory, filterCountries } from '../planner/categories.js';
import { rankStock } from '../planner/rank.js';
import { panelSx, tableSx } from './layout.js';

const NO_PRICES = {};

const fmt = (n) => (n === null || n === undefined ? '—' : Math.round(n).toLocaleString());

function formatAge(unixSeconds) {
  if (!unixSeconds) return 'unknown';
  const minutes = Math.max(0, Math.round((Date.now() / 1000 - unixSeconds) / 60));
  return minutes < 1 ? 'just now' : `${minutes} min ago`;
}

export default function FlightPanel({ onKeySaved }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [prices, setPrices] = useState(null);
  const [priceError, setPriceError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState('stock'); // 'stock' (per country) or 'plan' (routes from your cash and time)
  const [country, setCountry] = useState(Object.keys(COUNTRIES)[0]);
  const [categories, setCategories] = useState(() => getSetting('item_types'));
  const apiKey = getSetting('api_key');
  const capacity = getSetting('capacity');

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

  const marketPrices = prices?.prices ?? NO_PRICES;
  const itemTypes = prices?.types ?? NO_PRICES;

  function chooseCategories(next) {
    setCategories(next);
    setSetting('item_types', next);
  }

  const countryData = data?.countries?.[country];

  const rows = useMemo(
    () => (countryData ? rankStock(filterByCategory(countryData.stocks, itemTypes, categories), { capacity, marketPrices }) : []),
    [countryData, capacity, marketPrices, itemTypes, categories],
  );
  const planCountries = useMemo(
    () => filterCountries(data?.countries, itemTypes, categories),
    [data, itemTypes, categories],
  );

  return (
    <Paper elevation={3} sx={panelSx}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
        <Typography variant="h6">Flight inventory</Typography>
        <Button size="small" onClick={() => load()} disabled={loading}>
          {loading ? <CircularProgress size={16} /> : 'Refresh'}
        </Button>
      </Stack>

      {!apiKey && <ApiKeyPrompt onSaved={onKeySaved} />}

      {data?.stale && (
        <Alert severity="warning" sx={{ mb: 1 }}>
          YATA is unavailable. Showing cached data.
        </Alert>
      )}
      {error && !data && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
      {priceError && <Alert severity="info" sx={{ mb: 1 }}>{priceError}</Alert>}

      <ToggleButtonGroup size="small" exclusive fullWidth value={mode} onChange={(_, v) => v && setMode(v)} color="primary" sx={{ mb: 1 }}>
        <ToggleButton value="stock">Stock</ToggleButton>
        <ToggleButton value="plan">Plan a route</ToggleButton>
      </ToggleButtonGroup>

      <CategoryFilter selected={categories} onChange={chooseCategories} disabled={Object.keys(itemTypes).length === 0} />
      {Object.keys(itemTypes).length === 0 && prices === null && (
        <Typography variant="caption" color="text.secondary" display="block" mb={1}>
          Item types arrive with market prices, so the filter needs your Torn API key.
        </Typography>
      )}

      {mode === 'plan' && <PlanTab countries={planCountries} prices={marketPrices} />}

      {mode === 'stock' && (<>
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
            ? (categories.length ? 'No items here match the types you picked.' : 'None of the items here have a market value.')
            : 'No ranked items yet. Market prices are needed to estimate profit.'}
        </Typography>
      )}

      {rows.length > 0 && (
        <Table size="small" sx={tableSx}>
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
                <TableCell>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <ItemImage id={row.id} name={row.name} />
                    <span>{row.name}</span>
                  </Stack>
                </TableCell>
                <TableCell align="right">{fmt(row.units)}</TableCell>
                <TableCell align="right">{fmt(row.cost)}</TableCell>
                <TableCell align="right">{fmt(row.market)}</TableCell>
                <TableCell align="right">{fmt(row.profit)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      </>)}
    </Paper>
  );
}
