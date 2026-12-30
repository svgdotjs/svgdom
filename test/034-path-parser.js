import assert from 'assert'
import { describe, it } from 'mocha'
import { createSVGDocument } from '../main-module.js'
import { pathParser } from '../src/utils/pathUtils.js'

const fragments = d => pathParser(d).map(segment => segment.toPathFragment())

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
  it('ignores whitespace and delimiters between segments', () => {
    assert.deepStrictEqual(fragments('   '), [])
    assert.deepStrictEqual(fragments('M0\r0\fL1 1'), [
      ['M', 0, 0],
      ['L', 1, 1]
    ])
    assert.deepStrictEqual(
      fragments('\n\t M 0 0, L 10 10 , 20 20  Z \n m5 6'),
      [
        ['M', 0, 0],
        ['L', 10, 10],
        ['L', 20, 20],
        ['L', 0, 0],
        ['M', 5, 6]
      ]
    )
  })

  it('treats extra moveto pairs as absolute or relative lines', () => {
    assert.deepStrictEqual(fragments('M0 0 1 1'), [
      ['M', 0, 0],
      ['L', 1, 1]
    ])
    assert.deepStrictEqual(fragments('m1 1 1 1'), [
      ['M', 1, 1],
      ['L', 2, 2]
    ])
  })

  it('keeps leading zeros except at the two arc flags', () => {
    assert.deepStrictEqual(fragments('M012 34 L056 78'), [
      ['M', 12, 34],
      ['L', 56, 78]
    ])
    assert.deepStrictEqual(fragments('M00.5 1a012 32 045 0110 10'), [
      ['M', 0.5, 1],
      ['A', 12, 32, 45, 0, 1, 10.5, 11]
    ])
  })

  it('reads compact arcs with adjacent flags, signs and decimals', () => {
    assert.deepStrictEqual(
      fragments('M2,0a2 2 0 00-2 2a2 2 0 002 2a.5.5 0 011 0z'),
      [
        ['M', 2, 0],
        ['A', 2, 2, 0, 0, 0, 0, 2],
        ['A', 2, 2, 0, 0, 0, 2, 4],
        ['A', 0.5, 0.5, 0, 0, 1, 3, 4],
        ['L', 2, 0]
      ]
    )
  })

  it('keeps complete segments up to the first malformed one', () => {
    for (const suffix of [
      'L30',
      'L30Z',
      'X40 50',
      'L5 1e+',
      'L5 1e2e3',
      'L5 1e309',
      'A5 5 0 21 9 9',
      'A5 5 0 12 9 9'
    ]) {
      const path = createSVGDocument().createElement('path')
      path.setAttribute('d', 'M0 0L3 4' + suffix)
      assert.strictEqual(path.getTotalLength(), 5, suffix)
      assert.deepStrictEqual(
        pathBox(path.getAttribute('d')),
        [0, 0, 3, 4],
        suffix
      )
    }
  })

  it('separates coordinates after exponents and before plus signs', () => {
    assertSameBox('M1e-1.5L1E+1+2', 'M0.1 0.5L10 2')
    assertSameBox('M0 0a5 5 0 011e1+2', 'M0 0a5 5 0 0 1 10 2')
  })

  it('preserves precision across adjacent signed coordinates', () => {
    assert.deepStrictEqual(
      fragments('M0.12345678901234567-1.2345678901234567E+2L1.e-3+.75'),
      [
        ['M', 0.12345678901234566, -123.45678901234567],
        ['L', 0.001, 0.75]
      ]
    )
  })

  it('stops at a number after a closepath command', () => {
    assertSameBox('M0 0L10 5z20 30', 'M0 0L10 5z')
  })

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
