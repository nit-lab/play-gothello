(() => {
  const storageKey = "gothello-theme";
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
  const root = document.documentElement;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  let select;

  function readTheme() {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved === "light" || saved === "dark") return saved;
    } catch {
      // The current page can still change themes when browser storage is unavailable.
    }
    return "system";
  }

  let theme = readTheme();

  function applyTheme() {
    root.dataset.theme = theme === "system"
      ? (systemDark.matches ? "dark" : "light")
      : theme;
    themeColor.content = getComputedStyle(root).getPropertyValue("--paper").trim();
    if (select) select.value = theme;
  }

  applyTheme();
  systemDark.addEventListener("change", applyTheme);
  window.addEventListener("storage", event => {
    if (event.key !== storageKey && event.key !== null) return;
    theme = readTheme();
    applyTheme();
  });

  document.addEventListener("DOMContentLoaded", () => {
    select = document.querySelector("#color-theme");
    if (!select) return;
    select.value = theme;
    select.addEventListener("change", () => {
      theme = select.value;
      applyTheme();
      try {
        localStorage.setItem(storageKey, theme);
      } catch {
        // The selected theme stays active for the current page.
      }
    });
  });
})();
