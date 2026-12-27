import assert from 'assert'
import { describe, it } from 'mocha'
import { createSVGDocument } from '../main-module.js'

const groupBox = (name, attributes) => {
  const document = createSVGDocument()
  const g = document.createElement('g')
  const element = document.createElement(name)
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value)
  }
  g.appendChild(element)
  document.documentElement.appendChild(g)
  return g.getBBox()
}

const assertBox = (box, x, y, width, height) => {
  const actual = [box.x, box.y, box.width, box.height]
  const expected = [x, y, width, height]
  assert(
    actual.every((value, i) => Math.abs(value - expected[i]) < 1e-3),
    `${actual} is not close to ${expected}`
  )
}

describe('bbox of arcs', () => {
  it('uses the vertical radius of an ellipse for its height', () => {
    assertBox(groupBox('ellipse', { rx: 20, ry: 5 }), -20, -5, 40, 10)
    assertBox(groupBox('ellipse', { rx: 5, ry: 20 }), -5, -20, 10, 40)
    assertBox(groupBox('path', { d: 'M 0 0 A 20 5 0 0 1 40 0' }), 0, -5, 40, 5)
  })

  it('finds all extrema of a large arc', () => {
    // most of a circle around c + 2, c - 2
    const c = Math.sqrt(46)
    const d = 'M 0 0 A 10 10 0 1 0 4 -4'
    assertBox(groupBox('path', { d }), c - 8, c - 12, 20, 20)
  })

  it('scales the radii in each direction', () => {
    const circle = transform => groupBox('circle', { r: 10, transform })

    assertBox(circle('scale(2, 1)'), -20, -10, 40, 20)
    assertBox(circle('scale(0.5)'), -5, -5, 10, 10)
  })

  it('rotates the axes of an ellipse', () => {
    const ellipse = transform =>
      groupBox('ellipse', { rx: 20, ry: 5, transform })

    assertBox(ellipse('rotate(90)'), -5, -20, 10, 40)

    // half the width is sqrt((20 * cos(30))^2 + (5 * sin(30))^2)
    const x = Math.sqrt(300 + 6.25)
    const y = Math.sqrt(100 + 18.75)
    assertBox(ellipse('rotate(30)'), -x, -y, 2 * x, 2 * y)
  })

  it('handles skewed circles', () => {
    const x = 10 * Math.SQRT2
    assertBox(
      groupBox('circle', { r: 10, transform: 'skewX(45)' }),
      -x,
      -10,
      2 * x,
      20
    )
  })

  it('reverses the direction of a reflected arc', () => {
    // the upper half of a circle
    const d = 'M 0 0 A 10 10 0 0 1 20 0'

    assertBox(groupBox('path', { d }), 0, -10, 20, 10)
    assertBox(groupBox('path', { d, transform: 'scale(1, -1)' }), 0, 0, 20, 10)
  })
})
