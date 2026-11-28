import { NavLink } from 'react-router'

const links = [
  ['/', 'Home'],
  ['/upload', 'Upload'],
  ['/quiz', 'Diagnostic quiz'],
  ['/concepts', 'Concepts'],
  ['/animations', 'Animations'],
  ['/games', 'Games'],
  ['/forest', 'Forest'],
]

export default function Navbar() {
  return (
    <nav aria-label="Main">
      {links.map(([path, label]) => (
        <NavLink key={path} to={path} end={path === '/'}>{label}</NavLink>
      ))}
    </nav>
  )
}
