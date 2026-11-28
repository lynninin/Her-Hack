export function renderHome(main) {
  const title = document.createElement('h1')
  title.textContent = 'Knowledge Forest'
  const summary = document.createElement('p')
  summary.textContent = 'Explore course concepts through animations and games.'
  const link = document.createElement('a')
  link.className = 'button'
  link.href = './animations/animation.html'
  link.textContent = 'Explore animations'
  main.append(title, summary, link)
}
