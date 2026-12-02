import { describe, expect, it } from 'vitest'
import { isInMatch } from './use-in-match'

describe('full-window fight', () => {
  it('shows the setup screen only while nothing is armed, running or replaying', () => {
    expect(isInMatch(false, 'ready', false)).toBe(false)
    expect(isInMatch(true, 'ready', false)).toBe(true)
    expect(isInMatch(false, 'ready', true)).toBe(true)
    for (const phase of ['countdown', 'fighting', 'round-over', 'finished'] as const) expect(isInMatch(false, phase, false)).toBe(true)
  })
})
