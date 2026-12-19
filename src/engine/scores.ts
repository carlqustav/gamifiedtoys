// Best scores, one per game (not per build: a drift on the Scooter Board and
// one on the Long Ride count towards the same record). Kept lightly in a small
// first-party cookie for a year, so the guide's game button and the games'
// start and end cards can show it. Where cookies don't work (a page opened
// from file://, cookies turned off), localStorage stands in.

const PREFIX = 'gt_best_'
const YEAR = 60 * 60 * 24 * 365

function readCookie(name: string): string | null {
  try {
    for (const part of document.cookie.split(';')) {
      const [k, v] = part.trim().split('=')
      if (k === name) return decodeURIComponent(v ?? '')
    }
  } catch {
    // No document (Node) or cookies blocked.
  }
  return null
}

function readStore(name: string): string | null {
  try {
    return localStorage.getItem(name)
  } catch {
    return null
  }
}

/** The best score kept for a game, or 0. */
export function bestScore(game: string): number {
  const name = PREFIX + game
  const n = Math.max(Number(readCookie(name)) || 0, Number(readStore(name)) || 0)
  return Math.max(0, Math.round(n))
}

/** Keep a finished round's score if it beats the record. Returns the record before this round and after it. */
export function saveScore(game: string, score: number): { previous: number; best: number } {
  const previous = bestScore(game)
  const best = Math.max(previous, Math.round(score))
  if (best > previous) {
    const name = PREFIX + game
    try {
      document.cookie = `${name}=${best}; max-age=${YEAR}; path=/; SameSite=Lax`
    } catch {
      // Ignore: localStorage below.
    }
    try {
      localStorage.setItem(name, String(best))
    } catch {
      // Private mode: the record lasts as long as the page.
    }
  }
  return { previous, best }
}
