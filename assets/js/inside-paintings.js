// Keep visits from the experimental galleries on their original routes.
(() => {
  const italian = document.documentElement.lang === 'it';
  const page = italian ? 'dentro-la-pittura' : 'inside-the-paintings';
  if (location.hash !== '#' + page) return;

  const href = page + '.html#' + document.currentScript.dataset.work;
  const label = italian ? 'Torna a «Dentro la pittura»' : 'Back to Inside the Paintings';
  const back = document.querySelector('.viewer-header a');
  back.href = href;
  back.textContent = italian ? '← Indietro' : '← Back';
  back.setAttribute('aria-label', label);

  // The scene scripts have already selected the matching work in the other language.
  const language = document.querySelector('.viewer-header a[lang]');
  const version = new URLSearchParams(location.search).get('v');
  if (version && !language.search) language.search = new URLSearchParams({ v: version });
  language.hash = italian ? 'inside-the-paintings' : 'dentro-la-pittura';

  const fallback = document.querySelector('.viewer-error a');
  fallback.href = href;
  fallback.textContent = label;

  const prompt = document.createElement('p');
  prompt.append(fallback.cloneNode(true));
  document.getElementById('enter').after(prompt);
})();
