import { describe, expect, it } from 'vitest'
import { normalizeSettings } from '../app/domain/settings'

describe('tags do torneio', () => {
  it('torneios antigos ficam sem tags', () => {
    expect(normalizeSettings({}).tags).toEqual([])
    expect(normalizeSettings({ tags: ['casual', 'Casual'] }).tags).toEqual(['casual'])
  })
})
