const choice = new URLSearchParams(location.search).get('font');
const family = 'wf-' + choice;

if (choice && Array.from(document.fonts).some(face => face.family === family)) {
  document.body.style.fontFamily = family + ', sans-serif';
  const preview = new URL('./', location.href).href;
  for (const link of document.links) {
    if (link.href === preview || (link.href.startsWith(preview) && link.pathname.endsWith('.html'))) {
      link.search = '?font=' + choice;
    }
  }
}
