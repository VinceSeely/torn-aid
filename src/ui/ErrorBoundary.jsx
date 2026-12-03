import { Component } from 'react';
import { Alert, Button, Paper, Stack, Typography } from '@mui/material';
import { VERSION } from '../core/version.js';
import { panelSx } from './layout.js';

const shortStack = (error) => String(error?.stack ?? '').split('\n').slice(0, 4).join('\n');

/**
 * Catches a crash while a part of the widget draws, so one broken tab cannot make the whole widget disappear, and shows
 * what went wrong (with the version) right in the widget, where it can be photographed on a phone.
 *   label    which part this guards ("The Addiction tab")
 *   onSwitch optional: lets the player jump to a tab that works
 *   onReset  optional: clears the saved layout (open tab, collapsed state, position)
 *   plain    use bare HTML for the message, for the outermost guard, in case the styling library is what failed
 * A `key` that changes (the open tab) clears the error.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    try {
      console.error('[Torn Aid ' + VERSION + ']', error, info?.componentStack);
    } catch {
      // logging must not make things worse
    }
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const { label = 'This part', onSwitch, onReset, plain } = this.props;
    const retry = () => this.setState({ error: null });

    if (plain) {
      return (
        <div style={{ background: '#222', color: '#eee', padding: 12, borderRadius: 6, font: '13px sans-serif', maxWidth: 360 }}>
          <b>Torn Aid hit a problem</b> (v{VERSION})
          <div style={{ margin: '6px 0', color: '#f88' }}>{String(error?.message ?? error)}</div>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: 11, color: '#aaa', margin: '0 0 8px' }}>{shortStack(error)}</pre>
          <button onClick={retry} style={{ marginRight: 8 }}>Try again</button>
          {onReset && <button onClick={() => { onReset(); retry(); }}>Reset saved layout</button>}
        </div>
      );
    }
    return (
      <Paper elevation={3} sx={panelSx}>
        <Alert severity="error" sx={{ mb: 1 }}>
          <b>{label} hit a problem</b> (Torn Aid {VERSION}).
          <Typography variant="body2" sx={{ mt: 0.5 }}>{String(error?.message ?? error)}</Typography>
        </Alert>
        <Typography variant="caption" color="text.secondary" component="pre" sx={{ whiteSpace: 'pre-wrap', m: 0, mb: 1 }}>{shortStack(error)}</Typography>
        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
          <Button size="small" variant="outlined" onClick={retry}>Try again</Button>
          {onSwitch && <Button size="small" variant="outlined" onClick={() => { onSwitch(); retry(); }}>Go to Flights</Button>}
          {onReset && <Button size="small" variant="outlined" onClick={() => { onReset(); retry(); }}>Reset saved layout</Button>}
        </Stack>
      </Paper>
    );
  }
}
