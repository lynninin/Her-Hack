const root = new URL('../', import.meta.url);
const pages = [
  ['Home', 'index.html', 'home'],
  ['Battle', 'battle.html', 'battle'],
  ['Animation', 'animations/animation.html', 'animations'],
  ['My Forest', 'forest/forest.html', 'forest'],
];
for (const header of document.querySelectorAll('[data-kf-navigation]')) {
  header.className = 'kf-header';
  const inner = document.createElement('div');
  inner.className = 'kf-nav-inner';
  const brand = document.createElement('a');
  brand.className = 'kf-brand';
  brand.href = new URL('index.html', root);
  const icon = document.createElement('img');
  icon.src = new URL('animations/assets/forest-icon.svg', root);
  icon.alt = '';
  brand.append(icon, 'Knowledge Forest');
  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', 'Main navigation');
  for (const [label, path, key] of pages) {
    const link = document.createElement('a');
    link.href = new URL(path, root);
    link.textContent = label;
    if (document.body.classList.contains('kf-' + key)) link.setAttribute('aria-current', 'page');
    nav.append(link);
  }
  inner.append(brand, nav);
  header.append(inner);
}

window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
