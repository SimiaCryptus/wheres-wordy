// Synchronous zero-FOUC theme boot script (external for strict CSP `script-src 'self'`).
(() => {
  try {
    const supported = new Set([
      'mainMenu',
      'newGame',
      'hardcoreMode',
      'synthwave',
      'hydroZone',
      'jungleBiome',
      'questLog',
      'powerUp',
      'storybook',
    ]);
    const aliases = {
      dark: 'mainMenu',
      slate: 'mainMenu',
      midnight: 'mainMenu',
      cosmic: 'mainMenu',
      light: 'newGame',
      paper: 'newGame',
      ivory: 'newGame',
      classic: 'newGame',
      highContrast: 'hardcoreMode',
      contrast: 'hardcoreMode',
      blueprint: 'hydroZone',
      aegean: 'hydroZone',
      forest: 'jungleBiome',
      terracotta: 'questLog',
      ochrePaper: 'questLog',
      matcha: 'powerUp',
      solarpunk: 'powerUp',
      neon: 'synthwave',
      saveRoom: 'hydroZone',
      voidRunner: 'mainMenu',
      finalBoss: 'synthwave',
      lavaLevel: 'synthwave',
      rainbowRoad: 'questLog',
    };
    const lightSet = new Set([
      'newGame',
      'questLog',
      'powerUp',
      'storybook',
      'rainbowRoad',
      'light',
      'paper',
      'ivory',
      'classic',
      'terracotta',
      'ochrePaper',
      'matcha',
    ]);

    const urlTheme = new URLSearchParams(window.location.search).get('theme');
    const override = localStorage.getItem('cognotik:theme:game:wheres-wordy');
    const siteChoice = localStorage.getItem('cognotik:theme');
    const choice =
      urlTheme || (override && supported.has(override) ? override : null) || siteChoice || 'auto';

    const dark = !window.matchMedia || window.matchMedia('(prefers-color-scheme: dark)').matches;
    const candidate = choice === 'auto' ? (dark ? 'mainMenu' : 'newGame') : choice;
    let resolved = supported.has(candidate) ? candidate : null;
    if (!resolved) {
      let hop = candidate;
      for (let i = 0; i < 3; i++) {
        const next = aliases[hop];
        if (!next) break;
        if (supported.has(next)) {
          resolved = next;
          break;
        }
        hop = next;
      }
    }
    if (!resolved) {
      resolved = lightSet.has(candidate) ? 'newGame' : 'mainMenu';
    }

    const scheme = lightSet.has(resolved) ? 'light' : 'dark';
    const root = document.documentElement;
    root.setAttribute('data-theme', resolved);
    root.dataset.themeChoice = choice;
    root.dataset.themeScheme = scheme;
    root.style.colorScheme = scheme;
  } catch {
    const root = document.documentElement;
    root.setAttribute('data-theme', 'mainMenu');
    root.dataset.themeScheme = 'dark';
    root.style.colorScheme = 'dark';
  }
})();
