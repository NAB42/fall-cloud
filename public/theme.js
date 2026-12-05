(() => {
  const key = 'fall-cloud-theme';
  const root = document.documentElement;

  function readTheme() {
    try {
      return localStorage.getItem(key) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  }

  root.dataset.theme = readTheme();

  document.addEventListener('DOMContentLoaded', () => {
    const toggle = document.querySelector('[data-theme-toggle]');
    if (!toggle) return;

    function applyTheme(theme) {
      root.dataset.theme = theme;
      toggle.textContent = theme === 'dark' ? 'Light mode' : 'Dark mode';
    }

    applyTheme(root.dataset.theme);
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(theme);
      try {
        localStorage.setItem(key, theme);
      } catch {
        // The toggle still works on this page when storage is unavailable.
      }
    });
    window.addEventListener('storage', event => {
      if (event.key === key || event.key === null) applyTheme(readTheme());
    });
  });
})();
