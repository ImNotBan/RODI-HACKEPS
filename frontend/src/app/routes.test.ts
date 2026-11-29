import { describe, expect, it } from 'vitest'
import { nextSectionRoute, prevRoute, type RouteKey } from './routes'

describe('nextSectionRoute', () => {
  it.each<[RouteKey, RouteKey]>([
    ['vehicle', 'tires'],
    ['tires', 'exterior'],
    ['capture', 'exterior'],
    ['exterior', 'review'],
    ['review', 'report'],
  ])('%s salta a la secció %s', (current, expected) => {
    expect(nextSectionRoute(current)?.key).toBe(expected)
  })

  it.each<RouteKey>(['start', 'report'])('%s no ofereix cap salt', (current) => {
    expect(nextSectionRoute(current)).toBeUndefined()
  })
})

describe('prevRoute', () => {
  it('torna de la carrosseria a pneumàtics', () => {
    expect(prevRoute('exterior')?.key).toBe('tires')
    expect(prevRoute('capture')?.key).toBe('tires')
    expect(prevRoute('review')?.key).toBe('exterior')
  })
})
