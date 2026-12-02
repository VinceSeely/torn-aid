// A short beep and a vibration for alerts. Browsers may block sound until the page has had a click, so
// every step is best-effort: the on-screen toast is what always shows.
export function alertUser() {
  try {
    navigator.vibrate?.([200, 100, 200]);
  } catch {}
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
    osc.onended = () => ctx.close();
  } catch {}
}
