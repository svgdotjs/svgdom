import assert from 'assert'
import { describe, it } from 'mocha'
import { createSVGDocument } from '../main-module.js'

const createPath = d => {
  const path = createSVGDocument().createElement('path')
  path.setAttribute('d', d)
  return path
}

const assertPoint = (point, x, y) =>
  assert(
    Math.hypot(point.x - x, point.y - y) < 1e-3,
    `${point.x},${point.y} is not close to ${x},${y}`
  )

describe('getPointAtLength()', () => {
  it('measures the distance on a curve', () => {
    // straight lines, so the distance is the x coordinate
    const cubic = createPath('M 0 0 C 0 0 0 0 100 0')
    const quadratic = createPath('M 0 0 Q 0 0 100 0')
    for (const x of [0, 1, 25, 50, 99, 100]) {
      assert(Math.abs(cubic.getPointAtLength(x).x - x) < 0.1)
      assert(Math.abs(quadratic.getPointAtLength(x).x - x) < 0.1)
    }
  })

  it('measures the distance on an arc', () => {
    const d = 'A 100 10 0 0 1 200 0'
    const path = createPath('M 0 0' + d)
    for (const length of [5, 50, 150]) {
      const { x, y } = path.getPointAtLength(length)
      // the same arc, but ending at the point
      const start = createPath(`M 0 0 A 100 10 0 0 1 ${x} ${y}`)
      assert(Math.abs(start.getTotalLength() - length) < 1e-3)
    }
  })

  it('splits evenly by distance along several segments', () => {
    const path = createPath('M 0 0 C 0 60 10 90 90 90 A 60 20 30 0 1 0 0 L 5 5')
    const steps = 200
    const step = path.getTotalLength() / steps
    let last = path.getPointAtLength(0)
    for (let i = 1; i <= steps; ++i) {
      const point = path.getPointAtLength(i * step)
      const distance = Math.hypot(point.x - last.x, point.y - last.y)
      assert(distance < step * 1.1, `${distance} at ${i}, expected ${step}`)
      last = point
    }
  })

  it('accepts a length just below the total length', () => {
    const path = createPath('M 0 0 L 2 4 A 6 5 0 0 1 1 1')
    assertPoint(path.getPointAtLength(path.getTotalLength() - 1e-15), 1, 1)
    const closed = createPath('M 0 0 H 3 L 3 7 L 0 0 Z')
    assertPoint(closed.getPointAtLength(closed.getTotalLength() - 1e-15), 0, 0)
  })

  it('keeps the points on lines and circles', () => {
    assertPoint(createPath('M 0 0 L 30 40').getPointAtLength(25), 15, 20)
    assertPoint(createPath('M 9 9 H 19 V 29').getPointAtLength(15), 19, 14)
    const circle = createPath('M 0 0 A 50 50 0 0 1 100 0')
    assertPoint(circle.getPointAtLength(25 * Math.PI), 50, -50)
  })
})
