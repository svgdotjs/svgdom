import assert from 'node:assert/strict'
import {
  InvalidSelectorError,
  parseSelector
} from '../src/other/css/selectorParser.js'
import { CssQuery } from '../src/other/CssQuery.js'

describe('selector parser', () => {
  it('produces a matching-independent selector representation', () => {
    const [selector] = parseSelector('svg > g.item[data-id="1" i]:first-child')

    assert.equal(selector.length, 2)
    assert.equal(selector[0][1].tag, 'svg')
    assert.equal(selector[1][0], '>')
    assert.deepEqual(selector[1][1].classList, ['item'])
    assert.deepEqual(selector[1][1].attrs[0], {
      prefix: null,
      name: 'data-id',
      operator: '=',
      value: '1',
      insensitive: true
    })
    assert.deepEqual(selector[1][1].pseudos, [
      { name: 'first-child', argument: '' }
    ])
  })

  it('parses escaped and non-ASCII class names', () => {
    const classes = {
      '.md\\:flex': ['md:flex'],
      '.größe': ['größe'],
      '.\\31 st': ['1st'],
      '.w-\\[10px\\].a\\.b': ['w-[10px]', 'a.b'],
      '.a.b': ['a', 'b']
    }

    for (const [selector, expected] of Object.entries(classes)) {
      const [[[, compound]]] = parseSelector(selector)
      assert.deepEqual(compound.classList, expected)
    }
  })

  it('parses attributes and pseudo-classes after an escaped class', () => {
    const [[[, first]]] = parseSelector('.md\\:flex:first-child')
    assert.deepEqual(first.classList, ['md:flex'])
    assert.deepEqual(first.pseudos, [{ name: 'first-child', argument: '' }])

    const [[[, second]]] = parseSelector('.a\\.b[x]')
    assert.deepEqual(second.classList, ['a.b'])
    assert.equal(second.attrs[0].name, 'x')
  })

  it('rejects malformed class names', () => {
    for (const selector of ['.', '.a.', '.a..b', '.a\\']) {
      assert.throws(() => parseSelector(selector), InvalidSelectorError)
    }
  })

  it('parses escaped and non-ASCII tag names', () => {
    const tags = {
      größe: 'größe',
      'gr\\f6\\df e': 'größe',
      'x\\:foo.a[b]': 'x:foo',
      '*.a': '*'
    }

    for (const [selector, expected] of Object.entries(tags)) {
      const [[[, compound]]] = parseSelector(selector)
      assert.equal(compound.tag, expected)
    }
  })

  it('parses escaped and non-ASCII attribute names', () => {
    const parse = selector => {
      const [[[, compound]]] = parseSelector(selector)
      const [{ prefix, name, operator, value }] = compound.attrs
      return [prefix, name, operator, value]
    }

    assert.deepEqual(parse('[größe]'), [null, 'größe', '*', ''])
    assert.deepEqual(parse('[a\\:b="c"]'), [null, 'a:b', '=', 'c'])
    assert.deepEqual(parse('[a\\3a b|=c]'), [null, 'a:b', '|=', 'c'])
    assert.deepEqual(parse('[a\\.b|c\\]d~=e]'), ['a.b', 'c]d', '~=', 'e'])
    assert.deepEqual(parse('[*|größe]'), ['*', 'größe', '*', ''])
  })

  it('parses quoted attribute values with brackets', () => {
    const values = {
      '[a="b]c"]': 'b]c',
      "[a=']']": ']',
      '[a="[b]" i]': '[b]',
      '[a= "b]" ]': 'b]',
      '[a="b]\'c"]': "b]'c"
    }

    for (const [selector, expected] of Object.entries(values)) {
      const [[[, compound]]] = parseSelector(`${selector}.d[e="]"]`)
      assert.deepEqual(
        compound.attrs.map(attr => attr.value),
        [expected, ']']
      )
      assert.deepEqual(compound.classList, ['d'])
    }

    assert.throws(() => parseSelector('[a=b]c]'), InvalidSelectorError)
  })

  it('parses escapes, whitespace and case flags in attribute values', () => {
    const parse = selector => {
      const [[[, compound]]] = parseSelector(selector)
      const [{ operator, value, insensitive }] = compound.attrs
      return [operator, value, insensitive]
    }

    assert.deepEqual(parse('[a="b\\"\\]\\5d c"]'), ['=', 'b"]]c', false])
    assert.deepEqual(parse('[a=b\\:c\\ d]'), ['=', 'b:c d', false])
    assert.deepEqual(parse('[ a ^= "b"i ]'), ['^=', 'b', true])
    assert.deepEqual(parse('[a=i]'), ['=', 'i', false])
    assert.deepEqual(parse('[a=i I]'), ['=', 'i', true])
    assert.deepEqual(parse('[a=""]'), ['=', '', false])
    // not allowed by CSS without quotes, but supported here
    assert.deepEqual(parse('[href=#a]'), ['=', '#a', false])
    assert.deepEqual(parse('[a=1.5]'), ['=', '1.5', false])
  })

  it('rejects malformed attribute values', () => {
    for (const selector of [
      '[a=]',
      '[a==b]',
      '[a!=b]',
      '[a*b]',
      '[a=b c]',
      '[a="b"c]',
      '[a="b\n"]'
    ]) {
      assert.throws(() => parseSelector(selector), InvalidSelectorError)
    }
  })

  it('does not join the parts around ids and pseudo-classes', () => {
    for (const selector of ['.a:not(b)c', '.a:is(b)-c', '#a*', ':not(a)b']) {
      assert.throws(() => parseSelector(selector), InvalidSelectorError)
    }
  })

  it('parses classes and attributes in any order', () => {
    const [[[, compound]]] = parseSelector('[a].b\\[c\\][d=e].f')
    assert.deepEqual(compound.classList, ['b[c]', 'f'])
    assert.deepEqual(
      compound.attrs.map(attr => attr.name),
      ['a', 'd']
    )
  })

  it('rejects malformed tag and attribute names', () => {
    for (const selector of ['\\*', 'a\\', '[a\\]', '[]', '[a|]', '.a[b]c']) {
      assert.throws(() => parseSelector(selector), InvalidSelectorError)
    }
  })

  it('supports forgiving selector-list parsing explicitly', () => {
    assert.equal(parseSelector('.valid, ???', { forgiving: true }).length, 1)
    assert.throws(() => parseSelector('.valid, ???'), InvalidSelectorError)
  })

  it('rejects malformed combinators while allowing relative selectors', () => {
    for (const selector of ['> rect', 'g>>rect', 'g >', 'g, > rect']) {
      assert.throws(() => parseSelector(selector), InvalidSelectorError)
    }

    const [relative] = parseSelector('> rect', { relative: true })
    assert.equal(relative[0][0], '>')
    assert.equal(relative[0][1].tag, 'rect')
  })

  it('validates unsupported pseudo-classes when compiling a query', () => {
    assert.throws(() => new CssQuery(':unsupported'), InvalidSelectorError)
  })

  it('bounds the shared parsed-selector cache', () => {
    CssQuery.cache.clear()
    for (let index = 0; index < 75; index++) new CssQuery(`item-${index}`)

    assert.equal(CssQuery.cache.size, 50)
    assert.equal(CssQuery.cache.has('item-0'), false)
    assert.equal(CssQuery.cache.has('item-74'), true)
  })
})
