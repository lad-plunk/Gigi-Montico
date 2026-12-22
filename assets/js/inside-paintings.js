// Keep visits from the experimental gallery on their original route.
(() => {
  if (location.hash !== '#inside-the-paintings') return;

  const href = 'inside-the-paintings.html#' + document.currentScript.dataset.work;
  const back = document.querySelector('.viewer-header a');
  back.href = href;
  back.textContent = '← Back';
  back.setAttribute('aria-label', 'Back to Inside the Paintings');

  const fallback = document.querySelector('.viewer-error a');
  fallback.href = href;
  fallback.textContent = 'Back to Inside the Paintings';

  const prompt = document.createElement('p');
  prompt.append(fallback.cloneNode(true));
  document.getElementById('enter').after(prompt);
})();
