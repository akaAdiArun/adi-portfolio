import { TransitionLink as Link } from './TransitionLink'
import { useRouter } from 'next/router'
import { useEffect, useRef, useState } from 'react'
import { asset, profile } from '@/content'

export function Arrow({ angle = -45, size = 20 }: { angle?: number; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      style={{ transform: 'rotate(' + angle + 'deg)' }}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
    >
      <path d="M3 12h17m-7-7 7 7-7 7" />
    </svg>
  )
}
export function Monogram() {
  return (
    <svg viewBox="0 0 57 32" aria-hidden="true" fill="currentColor">
      <path d="M0 32 17 0h9l4 9-6 11-3-8-10 20zm18 0L35 0h7l15 32H46L38 13 28 32z" />
    </svg>
  )
}

function Logo({ home }: { home: boolean }) {
  // On the homepage, use the same Lenis anchor handler as the menu.
  // It cancels wheel momentum before scrolling, even on a repeated #top.
  const HomeLink = home ? 'a' : Link
  return (
    <HomeLink href={home ? '#top' : '/#top'} aria-label="Adi Arunkumar, home" className="logo">
      <Monogram />
    </HomeLink>
  )
}

const links = ['About', 'Work', 'Skills', 'Background']

export function Resume() {
  return (
    profile.resume && (
      <a href={asset(profile.resume)} download>
        Résumé <Arrow angle={90} size={16} />
      </a>
    )
  )
}

export function Navigation() {
  const { pathname } = useRouter()
  const [open, toggle] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const header = useRef<HTMLElement>(null)
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        toggle(false)
        menuButton.current?.focus()
      }
    }
    function close(e: Event) {
      if (!header.current?.contains(e.target as Node)) toggle(false)
    }
    if (!open) return
    document.addEventListener('keydown', escape)
    document.addEventListener('pointerdown', close)
    document.addEventListener('focusin', close)
    return () => {
      document.removeEventListener('keydown', escape)
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('focusin', close)
    }
  }, [open])

  return (
    <header
      ref={header}
      className={open ? 'expanded' : ''}
      onClick={(e) => {
        if ((e.target as Element).closest('a')) toggle(false)
      }}
    >
      <div className="wrap bar">
        <Logo home={pathname === '/'} />
        {profile.available && (
          <span className="available">
            <i />
            <span>Available for work</span>
          </span>
        )}
        <a className="pill touch" href="#contact">
          Get in touch <Arrow size={17} />
        </a>
        <button
          className="menu"
          aria-controls="nav"
          aria-expanded={open}
          aria-label={open ? 'Close menu' : 'Open menu'}
          ref={menuButton}
          onClick={() => toggle(!open)}
        >
          {open ? 'Close' : 'Menu'}
          <span>
            <i />
            <i />
          </span>
        </button>
        <nav data-lenis-prevent id="nav" aria-label="Main">
          {links.map((label) => {
            const hash = '#' + label.toLowerCase()
            return pathname === '/' ? (
              <a key={label} href={hash}>
                {label}
              </a>
            ) : (
              <Link key={label} href={'/' + hash}>
                {label}
              </Link>
            )
          })}
          <Resume />
        </nav>
      </div>
    </header>
  )
}

export function Footer() {
  return (
    <footer id="contact" data-wave-sky>
      <div className="wrap">
        <div className="eyebrow">
          <i />
          Contact
        </div>
        <h2 data-reveal>
          Get in touch<span>.</span>
        </h2>
        {profile.email && (
          <a className="email" href={'mailto:' + profile.email}>
            {profile.email} <Arrow size={32} />
          </a>
        )}
        <div className="footRow">
          <small>
            © {process.env.NEXT_PUBLIC_BUILD_YEAR} {profile.name}
          </small>
          <div className="social">
            <a href={profile.github}>
              GitHub <Arrow size={16} />
            </a>
            {profile.linkedin && (
              <a href={profile.linkedin}>
                LinkedIn <Arrow size={16} />
              </a>
            )}
            <Resume />
          </div>
          <a href="#top" className="toTop" aria-label="Back to top">
            <Arrow angle={-90} size={24} />
          </a>
        </div>
      </div>
    </footer>
  )
}
