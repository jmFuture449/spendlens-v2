// The frame around every screen: sidebar on desktop, top bar + full-screen menu on phones.
// Same names and markup as the design system's Sidebar component.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { screenOrder, texts, type ScreenId } from '../texts'

type ShellProps = {
  active: ScreenId
  onSelect: (screen: ScreenId) => void
  children: ReactNode
  wide?: boolean // the dashboard uses the whole screen width
}

/** "01", "02", "03" in front of each menu entry */
const number = (i: number) => String(i + 1).padStart(2, '0')

function Wordmark({ small }: { small?: boolean }) {
  return (
    <div className={small ? 'wordmark-small' : 'sl-wordmark'}>
      {texts.appName}
      <i aria-hidden="true" />
    </div>
  )
}

function Sidebar({ active, onSelect }: Omit<ShellProps, 'children' | 'wide'>) {
  return (
    <nav className="sl-sidebar" aria-label={texts.mainNav}>
      <Wordmark />
      <ul className="sl-nav">
        {screenOrder.map((id, i) => (
          <li key={id}>
            <button type="button" aria-current={id === active ? 'page' : undefined} onClick={() => onSelect(id)}>
              <span className="sl-nav-num">{number(i)}</span>
              {texts.screens[id].nav}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function MobileMenu({ active, onSelect, onClose }: Omit<ShellProps, 'children' | 'wide'> & { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)

  // When the menu opens, move keyboard focus into it; Escape closes it.
  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div id="menu" className="menu" role="dialog" aria-modal="true" aria-label={texts.menu}>
      <div className="menu-head">
        <Wordmark small />
        <button ref={closeRef} className="menu-button" type="button" onClick={onClose}>
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M4 4l10 10M14 4L4 14" />
          </svg>
          {texts.closeMenu}
        </button>
      </div>
      <nav aria-label={texts.mainNav}>
        <ul>
          {screenOrder.map((id, i) => (
            <li key={id}>
              <button
                type="button"
                className="menu-link"
                aria-current={id === active ? 'page' : undefined}
                onClick={() => onSelect(id)}
              >
                <span>{number(i)}</span>
                {texts.screens[id].nav}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

export function Shell({ active, onSelect, children, wide }: ShellProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)

  // useCallback keeps the same function between renders, so the menu doesn't re-run its focus code.
  const closeMenu = useCallback(() => {
    setMenuOpen(false)
    menuButtonRef.current?.focus() // give focus back to the Menu button
  }, [])

  return (
    <div className="app">
      <header className="topbar">
        <Wordmark small />
        <button
          ref={menuButtonRef}
          className="menu-button"
          type="button"
          aria-expanded={menuOpen}
          aria-controls="menu"
          onClick={() => setMenuOpen(true)}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M2 4.5h14M2 9h14M2 13.5h14" />
          </svg>
          {texts.menu}
        </button>
      </header>
      {menuOpen && (
        <MobileMenu
          active={active}
          onClose={closeMenu}
          onSelect={(id) => {
            onSelect(id)
            closeMenu()
          }}
        />
      )}
      <div className="app-side">
        <Sidebar active={active} onSelect={onSelect} />
      </div>
      <main className={wide ? 'app-main wide' : 'app-main'}>{children}</main>
    </div>
  )
}
