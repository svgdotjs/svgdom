import assert from 'assert'
import { describe, it } from 'mocha'
import { createSVGDocument } from '../main-module.js'

const pathBox = d => {
  const path = createSVGDocument().createElement('path')
  path.setAttribute('d', d)
  const { x, y, width, height } = path.getBBox()
  return [x, y, width, height]
}

const assertSameBox = (actual, expected) => {
  const a = pathBox(actual)
  const b = pathBox(expected)
  assert(
    a.every((value, i) => Math.abs(value - b[i]) < 1e-9),
    `${actual} gives ${a}, ${expected} gives ${b}`
  )
}

describe('path parser', () => {
  it('reads arc flags that are not followed by a separator', () => {
    assertSameBox('M0 0a5 5 0 0110 0', 'M0 0a5 5 0 0 1 10 0')
    assertSameBox('M0 0a5 5 0 11.5.5', 'M0 0a5 5 0 1 1 .5 .5')
    assertSameBox('M0 0A5 5 0 00-10-5', 'M0 0A5 5 0 0 0 -10 -5')
    assertSameBox('M0 0a5 5 0 1 010 5', 'M0 0a5 5 0 1 0 10 5')
    // Without a repeated letter
    assertSameBox(
      'M0 0a5 5 0 1010 0 5 5 0 10-10 0z',
      'M0 0a5 5 0 1 0 10 0a5 5 0 1 0 -10 0z'
    )
  })

  it('reflects the control point of a curve of the same kind only', () => {
    // The first control point is the current point
    assertSameBox('M0 0C0 10 10 10 10 0T20 0', 'M0 0C0 10 10 10 10 0Q10 0 20 0')
    assertSameBox(
      'M0 0Q5 10 10 0S20 -10 20 0',
      'M0 0Q5 10 10 0C10 0 20 -10 20 0'
    )
    // The first control point is reflected
    assertSameBox('M0 0Q5 10 10 0T20 0', 'M0 0Q5 10 10 0Q15 -10 20 0')
    assertSameBox(
      'M0 0C0 10 10 10 10 0S20 10 20 0',
      'M0 0C0 10 10 10 10 0C10 -10 20 10 20 0'
    )
  })
})
