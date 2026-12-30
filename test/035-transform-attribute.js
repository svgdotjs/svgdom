import assert from 'node:assert/strict'
import { createSVGDocument } from '../main-module.js'

const matrixOf = transform => {
  const rect = createSVGDocument().createElement('rect')
  rect.setAttribute('transform', transform)
  const { a, b, c, d, e, f } = rect.matrixify()
  return [a, b, c, d, e, f]
}

describe('transform attribute', () => {
  it('allows whitespace inside the parentheses', () => {
    assert.deepEqual(matrixOf('matrix( 1, 0, 0, 1, 4,5) '), [1, 0, 0, 1, 4, 5])
    assert.deepEqual(matrixOf('translate( 10 20 )'), [1, 0, 0, 1, 10, 20])
    assert.deepEqual(
      matrixOf('translate(\n  10,\n  20\n) scale( 2 )'),
      [2, 0, 0, 2, 10, 20]
    )
  })

  it('allows signs and decimal points to separate numbers', () => {
    assert.deepEqual(matrixOf('translate(10-20)'), [1, 0, 0, 1, 10, -20])
    assert.deepEqual(matrixOf('translate(-.5-.5)'), [1, 0, 0, 1, -0.5, -0.5])
    assert.deepEqual(matrixOf('matrix(1 0 0 1-1.5.5)'), [1, 0, 0, 1, -1.5, 0.5])
  })

  it('keeps exponents in one piece', () => {
    assert.deepEqual(matrixOf('translate(1e-3 5E+1)'), [1, 0, 0, 1, 0.001, 50])
    assert.deepEqual(matrixOf('translate(1.e2+.5)'), [1, 0, 0, 1, 100, 0.5])
    assert.deepEqual(matrixOf('translate(1e1-5)'), [1, 0, 0, 1, 10, -5])
  })
})
