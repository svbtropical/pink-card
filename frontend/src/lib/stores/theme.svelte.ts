const STORAGE_KEY = 'theme';

function createThemeStore() {
  let dark = $state(false);

  function init() {
    if (typeof window === 'undefined') return;
    const stored = localStorage.getItem(STORAGE_KEY);
    dark = stored === 'dark';
    apply();
  }

  function apply() {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', dark);
  }

  function toggle() {
    dark = !dark;
    localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light');
    apply();
  }

  return {
    get dark() { return dark; },
    init,
    toggle,
  };
}

export const themeStore = createThemeStore();
