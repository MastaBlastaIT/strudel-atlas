(() => {
  const frame = document.querySelector('#runner-frame');
  if (!frame) return;

  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin || event.source !== frame.contentWindow) return;
    if (event.data?.type !== 'wrangler-rally:height') return;
    const { height } = event.data;
    if (Number.isInteger(height) && height > 0) frame.style.height = `${height}px`;
  });
})();
