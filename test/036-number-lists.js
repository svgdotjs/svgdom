import assert from 'node:assert/strict'
import { createSVGDocument } from '../main-module.js'
import { Box } from '../src/other/Box.js'

describe('SVG number lists', () => {
  it('reads boxes with leading whitespace and adjacent coordinates', () => {
    assert.deepEqual(new Box('  10-5 1e2,50 '), new Box(10, -5, 100, 50))
  })

  it('uses the entire viewBox for the viewport transform', () => {
    const svg = createSVGDocument().documentElement
    svg.setAttribute('width', '200')
    svg.setAttribute('height', '100')
    svg.setAttribute('viewBox', '10-5 1e2 50')
    const { a, b, c, d, e, f } = svg.getScreenCTM()
    assert.deepEqual([a, b, c, d, e, f], [2, 0, 0, 2, -20, 10])
  })

  it('uses the same viewBox for text percentages', () => {
    const svg = createSVGDocument().documentElement
    svg.setAttribute('viewBox', '10-5 1e2 50')
    svg.innerHTML = '<text x="50%" y="20%">x</text>'
    const box = svg.firstChild.getBBox()
    svg.innerHTML = '<text x="50" y="10">x</text>'
    assert.deepEqual(box, svg.firstChild.getBBox())
  })

  it('keeps units on adjacent text offsets', () => {
    const svg = createSVGDocument().documentElement
    svg.setAttribute('viewBox', '0 0 100 50')
    svg.innerHTML = '<text font-size="10" dx="1em+2px" dy="10%-2e1">xx</text>'
    const box = svg.firstChild.getBBox()
    svg.innerHTML = '<text font-size="10" dx="10 2" dy="5 -20">xx</text>'
    assert.deepEqual(box, svg.firstChild.getBBox())
  })

  it('keeps later text offsets in place when a length is invalid', () => {
    const svg = createSVGDocument().documentElement
    svg.innerHTML = '<text dx="bad 20px" dy="2vw 5px">xx</text>'
    const box = svg.firstChild.getBBox()
    svg.innerHTML = '<text dx="0 20" dy="0 5">xx</text>'
    assert.deepEqual(box, svg.firstChild.getBBox())
  })

  for (const tag of ['polyline', 'polygon']) {
    it(`reads adjacent coordinates in ${tag} points`, () => {
      const shape = createSVGDocument().createElement(tag)
      shape.setAttribute('points', ' 0,0 1e1+5 .5.5 ')
      assert.deepEqual(shape.getBBox(), new Box(0, 0, 10, 5))
    })
  }
})
