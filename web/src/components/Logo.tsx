// The wordmark: the change rule standing in a line of before and after bars.
export function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden="true">
        <rect x="1" y="11" width="3" height="8" fill="currentColor" opacity="0.55" />
        <rect x="6" y="8" width="3" height="11" fill="currentColor" opacity="0.55" />
        <rect x="11" y="12" width="3" height="7" fill="currentColor" opacity="0.55" />
        <rect x="16.5" y="0" width="2" height="20" fill="var(--signal)" />
        <rect x="21" y="4" width="3" height="15" fill="currentColor" />
        <rect x="25" y="9" width="3" height="10" fill="currentColor" />
      </svg>
      <span className="logo-word">Tidemark</span>
    </span>
  )
}
