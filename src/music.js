export function setupMusic(audio, button) {
  const preferenceKey = 'startik-background-music';
  let enabled = true;
  let started = false;
  try { enabled = localStorage.getItem(preferenceKey) !== 'off'; } catch {}
  audio.volume = .56;

  function updateButton() {
    button.setAttribute('aria-pressed', String(enabled));
    button.title = enabled ? 'Mute music' : 'Unmute music';
  }

  function updatePlayback() {
    if (enabled && started && !document.hidden) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }

  button.addEventListener('click', () => {
    enabled = !enabled;
    if (enabled) started = true;
    try { localStorage.setItem(preferenceKey, enabled ? 'on' : 'off'); } catch {}
    updateButton();
    updatePlayback();
  });
  document.addEventListener('visibilitychange', updatePlayback);
  updateButton();

  return () => {
    started = true;
    updatePlayback();
  };
}
