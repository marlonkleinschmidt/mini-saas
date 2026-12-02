// Aplica o tema antes do primeiro paint (D-28, §22.4): script clássico e síncrono, primeiro item do
// <head>, porque a CSP `script-src 'self'` bloqueia script inline. A chave e as cores da
// `theme-color` são as mesmas de src/lib/theme.ts — mantenha os dois arquivos em sincronia.
(function () {
  var preference = 'system';
  try {
    var stored = localStorage.getItem('mini-saas:theme');
    if (stored === 'light' || stored === 'dark') preference = stored;
  } catch {
    // Armazenamento bloqueado: segue o sistema.
  }
  var light =
    preference === 'system'
      ? window.matchMedia('(prefers-color-scheme: light)').matches
      : preference === 'light';
  var root = document.documentElement;
  root.setAttribute('data-theme', light ? 'light' : 'dark');
  root.style.colorScheme = light ? 'light' : 'dark';
  // Este script vem antes da <meta name="theme-color"> no <head>: ela é atualizada quando o
  // documento termina de ser lido.
  document.addEventListener('DOMContentLoaded', function () {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', root.dataset.theme === 'light' ? '#f5fcfb' : '#080D0D');
  });
})();
