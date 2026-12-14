import { describe, expect, it } from 'vitest'
import { median } from './p2p.js'

describe('median', () => {
  it('takes the middle of the best ads and ignores junk', () => {
    expect(median([1504, 1503, 1503.1])).toBe(1503.1)
    expect(median([1493, 1494, 1494, 1493.98])).toBe(1493.99)
    expect(median([NaN, 0, -1])).toBeNull()
    expect(median([])).toBeNull()
  })
})
