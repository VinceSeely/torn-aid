import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Chip,
  IconButton,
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
import { getForeignStock, getStockHistory, syncSharedHistory } from '../api/yata.js';
import { getTravelSetup } from '../api/travelSetup.js';
import { getTravelStatus } from '../api/travelStatus.js';
import { getMarketPrices } from '../api/torn.js';
import { readPageCapacity, readPageMoney } from '../core/page.js';
import { getSetting, setSetting } from '../core/settings.js';
import { analyseItem } from '../stock/history.js';
import { stockStatus } from '../stock/status.js';
import { ASSUMED_CAPACITY, resolveCapacity } from '../planner/overrides.js';
import ApiKeyPrompt from './ApiKeyPrompt.jsx';
import CategoryFilter from './CategoryFilter.jsx';
import IgnoredList from './IgnoredList.jsx';
import ItemDetail from './ItemDetail.jsx';
import ItemImage from './ItemImage.jsx';
import PlanTab from './PlanTab.jsx';
import { COUNTRIES } from '../data/countries.js';
import { filterByCategory, filterCountries } from '../planner/categories.js';
import { dropIgnored, dropIgnoredCountries, ignoreItem, restoreItem } from '../planner/ignore.js';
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
  const [planeSetting, setPlaneSetting] = useState(() => getSetting('plan_plane'));
  const [travel, setTravel] = useState(null); // what we could tell about the player's plane options
  const [flying, setFlying] = useState(null); // whether the player is travelling now: { phase, key, arriveAt }
  // The travel page states the real capacity (while abroad), so it wins over the saved one.
  const pageCapacity = useMemo(() => readPageCapacity(), []);
  const lastPageCapacity = Number(getSetting('capacity_page')) || null;
  const [savedCapacity, setSavedCapacity] = useState(() => Number(getSetting('capacity'))); // the number you typed
  const [capacityYours, setCapacityYours] = useState(() => getSetting('capacity_set'));
  const [bonus, setBonus] = useState(() => Number(getSetting('capacity_bonus')));
  const [useBonus, setUseBonus] = useState(() => getSetting('capacity_use_bonus'));
  const [cash, setCash] = useState(() => getSetting('plan_cash') ?? String(readPageMoney() ?? '')); // what you typed, else the page's figure
  const [selected, setSelected] = useState(null); // item id open in the detail view
  const [ignored, setIgnored] = useState(() => getSetting('ignored_items'));
  const [historyTick, setHistoryTick] = useState(0); // bumps when shared history has been merged in
  const apiKey = getSetting('api_key');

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
    syncSharedHistory().then((changed) => changed && setHistoryTick((n) => n + 1));
    const fromPage = readPageCapacity();
    if (fromPage) setSetting('capacity_page', fromPage); // remembered as a fallback; your own number is never touched
    if (apiKey) {
      getTravelSetup(apiKey).then(setTravel).catch((err) => setTravel({ setup: null, problems: [err.message] }));
    }
  }, []);

  // Where the player is in a trip (the plan starts from there); looked at again each minute.
  useEffect(() => {
    if (!apiKey) return undefined;
    let alive = true;
    const look = () => getTravelStatus(apiKey).then((r) => alive && setFlying(r.status)).catch(() => alive && setFlying(null));
    look();
    const timer = setInterval(look, 60000);
    return () => { alive = false; clearInterval(timer); };
  }, [apiKey]);

  const refreshSetup = async () => {
    const fresh = await getTravelSetup(apiKey, { force: true });
    setTravel(fresh);
  };

  const plane = planeSetting === 'auto' ? travel?.setup?.best ?? 'standard' : planeSetting;
  const history = useMemo(() => getStockHistory(), [data, historyTick]);
  const meds = prices?.meds ?? NO_PRICES;

  function choosePlane(value) {
    setPlaneSetting(value);
    setSetting('plan_plane', value);
  }
  // Typed cash is kept; putting it back to the page's figure (what Reset does) forgets it.
  function chooseCash(value) {
    setCash(value);
    setSetting('plan_cash', value === String(readPageMoney() ?? '') ? null : value);
  }

  function chooseCapacity(value) {
    setSavedCapacity(value);
    setCapacityYours(true);
    setSetting('capacity', value);
    setSetting('capacity_set', true);
  }
  // Back to what the app works out by itself: the travel page, then your perks, then the base.
  function resetCapacity() {
    setSavedCapacity(ASSUMED_CAPACITY); // forget the typed number, so Settings and the plan agree again
    setCapacityYours(false);
    setSetting('capacity', ASSUMED_CAPACITY);
    setSetting('capacity_set', false);
  }
  function chooseBonus(value) {
    setBonus(value);
    setSetting('capacity_bonus', value);
  }
  function chooseUseBonus(value) {
    setUseBonus(value);
    setSetting('capacity_use_bonus', value);
  }
  // What plans use: the carry you have now, plus the extra you expect when you tick it.
  const perkTotal = travel?.setup?.capacity?.total ?? null; // base + "+ N travel items" perks, once your perks have been read
  const { value: capacity, source: capacitySource } = resolveCapacity({ yours: capacityYours, saved: savedCapacity, pageCapacity, perks: perkTotal, lastPage: lastPageCapacity });
  const autoCapacity = resolveCapacity({ yours: false, saved: savedCapacity, pageCapacity, perks: perkTotal, lastPage: lastPageCapacity });
  const planCapacity = capacity + (useBonus ? bonus : 0);


  const marketPrices = prices?.prices ?? NO_PRICES;
  const nowS = Math.floor(Date.now() / 1000);
  const itemTypes = prices?.types ?? NO_PRICES;

  function saveIgnored(next) {
    setIgnored(next);
    setSetting('ignored_items', next);
  }
  // Right after excluding something, offer to take it straight back (the notice goes after a few seconds).
  const [justIgnored, setJustIgnored] = useState(null);
  useEffect(() => {
    if (!justIgnored) return undefined;
    const timer = setTimeout(() => setJustIgnored(null), 10000);
    return () => clearTimeout(timer);
  }, [justIgnored]);
  const ignore = (id, name) => {
    saveIgnored(ignoreItem(ignored, id, name));
    setJustIgnored({ id, name: name ?? `Item ${id}` });
  };
  const restore = (id) => {
    saveIgnored(restoreItem(ignored, id));
    if (justIgnored && String(justIgnored.id) === String(id)) setJustIgnored(null);
  };

  function chooseCategories(next) {
    setCategories(next);
    setSetting('item_types', next);
  }

  const countryData = data?.countries?.[country];

  const rows = useMemo(
    () => (countryData ? rankStock(filterByCategory(dropIgnored(countryData.stocks, ignored), itemTypes, categories), { capacity: planCapacity, marketPrices }) : []),
    [countryData, planCapacity, marketPrices, itemTypes, categories, ignored],
  );
  const unfilteredCountries = useMemo(() => dropIgnoredCountries(data?.countries, ignored), [data, ignored]);
  const planCountries = useMemo(() => filterCountries(unfilteredCountries, itemTypes, categories), [unfilteredCountries, itemTypes, categories]);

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
      {justIgnored && (
        <Alert severity="info" sx={{ mb: 1 }} action={<Button color="inherit" size="small" onClick={() => restore(justIgnored.id)}>Undo</Button>}>
          {justIgnored.name} excluded.
        </Alert>
      )}

      {selected != null ? (
        <ItemDetail itemId={selected} countries={data?.countries} prices={marketPrices} types={itemTypes} meds={meds} history={history}
          plane={plane} capacity={planCapacity} cash={Number(String(cash).replace(/[^\d.]/g, '')) || 0} onBack={() => setSelected(null)}
          onIgnore={(id, name) => { ignore(id, name); setSelected(null); }} />
      ) : (<>
      <ToggleButtonGroup size="small" exclusive fullWidth value={mode} onChange={(_, v) => v && setMode(v)} color="primary" sx={{ mb: 1 }}>
        <ToggleButton value="stock">Stock</ToggleButton>
        <ToggleButton value="plan">Plan a route</ToggleButton>
      </ToggleButtonGroup>

      <CategoryFilter selected={categories} onChange={chooseCategories} disabled={Object.keys(itemTypes).length === 0} />
      <IgnoredList ignored={ignored} onRestore={restore} onRestoreAll={() => { saveIgnored({}); setJustIgnored(null); }} />
      {Object.keys(itemTypes).length === 0 && prices === null && (
        <Typography variant="caption" color="text.secondary" display="block" mb={1}>
          Item types arrive with market prices, so the filter needs your Torn API key.
        </Typography>
      )}

      {mode === 'plan' && (
        <PlanTab countries={planCountries} allCountries={unfilteredCountries} types={itemTypes} travelStatus={flying} prices={marketPrices} plane={plane} planeSetting={planeSetting} onPlaneSetting={choosePlane}
          setup={travel} capacity={capacity} onCapacity={chooseCapacity} history={history} capacitySource={capacitySource} pageCapacity={pageCapacity} autoCapacity={autoCapacity} onResetCapacity={resetCapacity} onRefreshSetup={refreshSetup}
          bonus={bonus} onBonus={chooseBonus} useBonus={useBonus} onUseBonus={chooseUseBonus} cash={cash} onCash={chooseCash} onSelectItem={setSelected} />
      )}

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
              <TableCell align="right">Stock</TableCell>
              <TableCell align="right">Cost</TableCell>
              <TableCell align="right">Market</TableCell>
              <TableCell align="right">Est. profit</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id} hover onClick={() => setSelected(row.id)} sx={{ cursor: 'pointer' }} title="Open this item">
                <TableCell>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <ItemImage id={row.id} name={row.name} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      {row.name}
                      <Typography variant="caption" display="block" color="text.secondary">
                        {stockStatus(analyseItem(history[country]?.[row.id], nowS), nowS).text}
                      </Typography>
                    </span>
                    <IconButton size="small" title="Ignore this item" aria-label={`Ignore ${row.name}`} sx={{ flexShrink: 0 }}
                      onClick={(e) => { e.stopPropagation(); ignore(row.id, row.name); }}>
                      🚫
                    </IconButton>
                  </Stack>
                </TableCell>
                <TableCell align="right">
                  {fmt(row.quantity)}
                  {row.units !== row.quantity && <Typography variant="caption" display="block" color="text.secondary" title="What your carry takes, which the profit is worked out on">buy {fmt(row.units)}</Typography>}
                </TableCell>
                <TableCell align="right">{fmt(row.cost)}</TableCell>
                <TableCell align="right">{fmt(row.market)}</TableCell>
                <TableCell align="right">
                  {fmt(row.profit)}
                  {row.units < planCapacity && row.fullProfit != null && (
                    <Typography variant="caption" display="block" color="text.secondary" title="What a full shelf would let you make">
                      full: {fmt(row.fullProfit)}
                    </Typography>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      </>)}
      </>)}
    </Paper>
  );
}
