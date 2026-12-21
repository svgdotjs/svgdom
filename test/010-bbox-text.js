import { createSVGWindow } from '../main-module.js'
import assert from 'assert'
import { getSegments } from '../src/utils/bboxUtils.js'

describe('bbox-text', () => {
  it("text doesn't return NaN in Box values", () => {
    const svgDoc = createSVGWindow().document
    const svgRoot = svgDoc.documentElement
    const text = svgDoc.createElement('text')
    text.style.fontSize = '16px'
    text.textContent = 'F'

    svgRoot.appendChild(text)
    const bboxText = getSegments(text).bbox()

    ;['left', 'x', 'top', 'y', 'width', 'height', 'right', 'bottom'].forEach(
      property => {
        assert(!isNaN(bboxText[property]))
      }
    )
  })

  it('applies dy before calculating bbox', () => {
    const svgDoc = createSVGWindow().document
    const text = svgDoc.createElementNS('http://www.w3.org/2000/svg', 'text')
    text.style.fontSize = '16px'
    text.setAttribute('y', '20')
    text.textContent = 'x'
    svgDoc.documentElement.appendChild(text)

    const text2 = svgDoc.createElementNS('http://www.w3.org/2000/svg', 'text')
    text2.style.fontSize = '16px'
    const tspan = svgDoc.createElementNS('http://www.w3.org/2000/svg', 'tspan')
    tspan.setAttribute('dy', '20')
    tspan.textContent = 'x'
    text2.appendChild(tspan)
    svgDoc.documentElement.appendChild(text2)

    assert(Math.abs(text.getBBox().y - text2.getBBox().y) < 1)
  })
  it('includes letter-spacing in text bounding boxes', () => {
    const svgDoc = createSVGWindow().document
    const text = svgDoc.createElement('text')
    text.style.fontSize = '20px'
    text.textContent = 'TEST'
    svgDoc.documentElement.appendChild(text)

    const width = text.getBBox().width
    text.setAttribute('letter-spacing', '5')

    assert(Math.abs(text.getBBox().width - width - 15) < 1e-9)
  })

  it('uses the inherited font size for multiline tspan offsets', () => {
    const svg = createSVGWindow().document.documentElement
    svg.innerHTML =
      '<text style="font-size:16.3295px"><tspan x="0">This is a multi line text</tspan><tspan x="0" dy="1.2em">This text has multiple lines</tspan></text>'
    const text = svg.firstChild
    const height = text.getBBox().height
    text.lastChild.setAttribute('dy', '0')
    assert(Math.abs(height - text.getBBox().height - 1.2 * 16.3295) < 1e-9)
  })

  it('uses the local font metrics and absolute lengths for text positions', () => {
    const svg = createSVGWindow().document.documentElement
    svg.innerHTML =
      '<text font-size="10"><tspan font-size="200%" x="1in" y="12pt" dx="-0.5em" dy="1ex">x</tspan></text>'
    const span = svg.firstChild.firstChild
    const box = span.getBBox()
    span.setAttribute('x', '0')
    span.setAttribute('y', '0')
    span.removeAttribute('dx')
    span.removeAttribute('dy')
    const origin = span.getBBox()
    assert(Math.abs(box.x - origin.x - 86) < 1e-9)
    // The bundled Open Sans has an x-height of 1096 units per 2048 em.
    assert(Math.abs(box.y - origin.y - (16 + (20 * 1096) / 2048)) < 1e-9)
  })

  it('resolves percentages against the corresponding viewport dimension', () => {
    const svg = createSVGWindow().document.documentElement
    svg.setAttribute('viewBox', '0 0 400 200')
    svg.innerHTML = '<text x="25%" y="50%" dx="10%" dy="-5%">x</text>'
    const text = svg.firstChild
    const box = text.getBBox()
    svg.innerHTML = '<text x="140" y="90">x</text>'
    assert.deepStrictEqual(box, svg.firstChild.getBBox())
  })
  it('resolves rem against the font size of the root element', () => {
    const svg = createSVGWindow().document.documentElement
    svg.innerHTML =
      '<g font-size="30"><text x="1rem" font-size="1.25rem">x</text></g>'
    const text = svg.firstChild.firstChild
    const box = text.getBBox()
    text.setAttribute('x', '16')
    text.setAttribute('font-size', '20')
    assert.deepStrictEqual(box, text.getBBox())

    text.setAttribute('font-size', '2rem')
    svg.setAttribute('font-size', '1.5rem')
    const relative = text.getBBox()
    text.setAttribute('font-size', '48')
    assert.deepStrictEqual(relative, text.getBBox())
  })

  it('inherits the font size when the unit is not supported', () => {
    const svg = createSVGWindow().document.documentElement
    svg.innerHTML = '<g font-size="30"><text font-size="2vw">x</text></g>'
    const text = svg.firstChild.firstChild
    const box = text.getBBox()
    text.removeAttribute('font-size')
    assert.deepStrictEqual(box, text.getBBox())
    assert(box.width > 0)
  })

  it('ignores invalid text positions', () => {
    const svg = createSVGWindow().document.documentElement
    svg.innerHTML =
      '<text x="50"><tspan>a</tspan><tspan x="abc">b</tspan></text>'
    const text = svg.firstChild
    const box = text.getBBox()
    text.lastChild.removeAttribute('x')
    assert.deepStrictEqual(box, text.getBBox())
  })
})
