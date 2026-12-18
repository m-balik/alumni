// The only script on the site. The CSP forbids inline handlers, so confirmations live here.
document.addEventListener('submit', (event) => {
  const form = event.target;
  const message = form.getAttribute('data-confirm');
  if (message && !window.confirm(message)) event.preventDefault();
});
