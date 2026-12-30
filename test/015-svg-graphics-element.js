import assert from 'assert'
import { describe, it } from 'mocha'
import { createHTMLDocument, createSVGDocument } from '../main-module.js'

const SVG_NS = 'http://www.w3.org/2000/svg'

describe('SVGGraphicsElement', () => {
  it('calculates a client rect when embedded below a plain HTML element', () => {
    const document = createHTMLDocument()
    const svg = document.createElementNS(SVG_NS, 'svg')
    svg.setAttribute('width', '100')
    svg.setAttribute('height', '50')
    document.body.appendChild(svg)

    const box = svg.getBoundingClientRect()

    assert.strictEqual(box.x, 0)
    assert.strictEqual(box.y, 0)
    assert.strictEqual(box.width, 100)
    assert.strictEqual(box.height, 50)
  })

  // Expected values are the ones of Chromium
  describe('bounding box of <use>', () => {
    const cases = [
      ['moves by x and y', '#rect', { x: 100, y: 50 }, [101, 52, 10, 20]],
      ['applies the transform of the target', '#moved', {}, [5, 6, 20, 40]],
      ['applies both', '#moved', { x: 100, y: 50 }, [105, 56, 20, 40]],
      ['works with groups', '#group', { x: 7, y: 8 }, [10, 12, 15, 5]],
      ['follows another <use>', '#use', { x: 1, y: 1 }, [102, 53, 10, 20]]
    ]

    for (const [name, href, attrs, expected] of cases) {
      it(name, () => {
        const document = createSVGDocument()
        const svg = document.documentElement
        svg.innerHTML = `
          <rect id="rect" x="1" y="2" width="10" height="20"/>
          <rect id="moved" transform="translate(5,6) scale(2)" width="10" height="20"/>
          <g id="group" transform="translate(3 4)">
            <rect width="5" height="5"/>
            <rect x="10" width="5" height="5"/>
          </g>
          <use id="use" href="#rect" x="100" y="50"/>`

        const use = document.createElementNS(SVG_NS, 'use')
        use.setAttribute('href', href)
        for (const key in attrs) use.setAttribute(key, attrs[key])
        svg.appendChild(use)

        const { x, y, width, height } = use.getBBox()
        assert.deepStrictEqual([x, y, width, height], expected)
      })
    }

    it('is transformed as a whole inside a group', () => {
      const document = createSVGDocument()
      const svg = document.documentElement
      svg.innerHTML =
        '<rect id="rect" x="1" y="2" width="10" height="20"/>' +
        '<g><use href="#rect" x="100" y="50" transform="scale(2)"/></g>'

      const { x, y, width, height } = svg.querySelector('g').getBBox()
      assert.deepStrictEqual([x, y, width, height], [202, 104, 20, 40])
    })
  })
})
