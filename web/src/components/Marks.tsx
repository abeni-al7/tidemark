import type { ChangeKind, Level } from '@tidemark/core'
import { KIND_WORDS } from '@tidemark/core'

// The change mark is a printed word in a box; the level is a square with the
// level written beside it. Neither relies on colour alone.

export function ChangeMark({ kind, step, provisional }: { kind: ChangeKind; step: number; provisional?: boolean }) {
  return (
    <span className={`mark mark-${kind} step${step}${provisional ? ' provisional' : ''}`}>
      {KIND_WORDS[kind]}
    </span>
  )
}

const LEVEL_WORDS: Record<Level, string> = { error: 'Error', warn: 'Warn', info: 'Info', debug: 'Debug', other: 'Other' }

export function LevelMark({ level }: { level: Level }) {
  return (
    <span className={`level level-${level}`}>
      <span className="level-square" aria-hidden="true" />
      {LEVEL_WORDS[level]}
    </span>
  )
}
