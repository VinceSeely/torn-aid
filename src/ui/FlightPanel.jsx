import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  Typography,
} from '@mui/material';
import { getForeignStock } from '../api/yata.js';
import { COUNTRIES } from '../data/countries.js';
import { rankStock } from '../planner/rank.js';

const NO_PRICES = {};

const fmt = (n) => (n === null || n === undefined ? '—' : Math.round(n).toLocaleString());

function formatAge(unixSeconds) {
  if (!unixSeconds) return 'unknown';
  const minutes = Math.max(0, Math.round((Date.now() / 1000 - unixSeconds) / 60));
  return minutes < 1 ? 'just now' : `${minutes} min ago`;
}

export default function FlightPanel({ capacity = 35, marketPrices = NO_PRICES }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [country, setCountry] = useState(Object.keys(COUNTRIES)[0]);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setData(await getForeignStock());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const countryData = data?.countries?.[country];

  const rows = useMemo(
    () => (countryData ? rankStock(countryData.stocks, { capacity, marketPrices }) : []),
    [countryData, capacity, marketPrices],
  );

  return (
    <Paper elevation={3} sx={{ p: 2, width: 440, maxHeight: '80vh', overflow: 'auto' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
        <Typography variant="h6">Flight inventory</Typography>
        <Button size="small" onClick={load} disabled={loading}>
          {loading ? <CircularProgress size={16} /> : 'Refresh'}
        </Button>
      </Stack>

      {data?.stale && (
        <Alert severity="warning" sx={{ mb: 1 }}>
          YATA is unavailable. Showing cached data.
        </Alert>
      )}
      {error && !data && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}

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
          No ranked items yet. Market prices are needed to estimate profit.
        </Typography>
      )}

      {rows.length > 0 && (
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Item</TableCell>
              <TableCell align="right">Units</TableCell>
              <TableCell align="right">Cost</TableCell>
              <TableCell align="right">Est. profit</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>{row.name}</TableCell>
                <TableCell align="right">{fmt(row.units)}</TableCell>
                <TableCell align="right">{fmt(row.cost)}</TableCell>
                <TableCell align="right">{fmt(row.profit)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Paper>
  );
}
