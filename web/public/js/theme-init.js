(function () {
  var stored = null;
  try {
    stored = window.localStorage.getItem('orvalho-theme');
  } catch (error) {
    stored = null;
  }
  var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = stored === 'dark' || stored === 'light' ? stored : (prefersDark ? 'dark' : 'light');
})();
