export class InvalidSelectorError extends Error {}

const whitespace = /[ \n\r\t\f]/

// CSS hexadecimal escapes consume up to six digits and one optional whitespace
// terminator. Returning the exact end keeps escaped punctuation out of parsing.
const escapeSequenceEnd = (string, index) => {
  let end = index + 1
  const hex = string.slice(end).match(/^[\da-f]{1,6}/i)
  if (!hex) return Math.min(end + 1, string.length)

  end += hex[0].length
  if (string[end] === '\r' && string[end + 1] === '\n') return end + 2
  if (whitespace.test(string[end] || '')) end++
  return end
}

// `%` is the matcher's internal descendant combinator. Keeping it as relation
// state avoids emitting whitespace tokens while the delimiter counters ensure
// that spaces and combinators inside attributes or pseudo arguments stay put.
const tokenizeSelector = (selector, relative) => {
  const queries = []
  let pairs = []
  let token = ''
  let relation = '%'
  let roundBrackets = 0
  let squareBrackets = 0
  let quote = ''

  const pushToken = () => {
    if (!token) return
    pairs.push([relation, token])
    token = ''
    relation = '%'
  }

  for (let index = 0; index < selector.length; index++) {
    const character = selector[index]
    if (character === '\\') {
      const end = escapeSequenceEnd(selector, index)
      token += selector.slice(index, end)
      index = end - 1
      continue
    }
    if (quote) {
      token += character
      if (character === quote) quote = ''
      continue
    }
    if (character === '"' || character === "'") {
      quote = character
      token += character
      continue
    }
    if (character === '(') roundBrackets++
    else if (character === ')') roundBrackets--
    else if (character === '[') squareBrackets++
    else if (character === ']') squareBrackets--
    if (roundBrackets < 0 || squareBrackets < 0) {
      throw new InvalidSelectorError('Unbalanced selector delimiters')
    }
    if (roundBrackets || squareBrackets || '()[]'.includes(character)) {
      token += character
      continue
    }
    if (character === ',') {
      pushToken()
      if (!pairs.length || relation !== '%') {
        throw new InvalidSelectorError('Empty selector')
      }
      queries.push(pairs)
      pairs = []
      relation = '%'
      continue
    }
    if (whitespace.test(character)) {
      pushToken()
      continue
    }
    if ('>~+'.includes(character)) {
      pushToken()
      if (relation !== '%' || (!pairs.length && !relative)) {
        throw new InvalidSelectorError('Unexpected selector combinator')
      }
      relation = character
      continue
    }
    token += character
  }

  if (quote || roundBrackets || squareBrackets) {
    throw new InvalidSelectorError('Unclosed selector delimiter')
  }
  pushToken()
  if (relation !== '%') {
    throw new InvalidSelectorError('Trailing selector combinator')
  }
  queries.push(pairs)
  return queries
}

// The readers below start at an index and return the value they read together with
// the index after it, or null if there is nothing valid to read.

const readEscape = (string, index) => {
  if (!/[^\n\r\f]/.test(string[index + 1] || '')) return null

  const end = escapeSequenceEnd(string, index)
  const hex = string.slice(index + 1, index + 7).match(/^[\da-f]+/i)
  if (!hex) return { value: string[index + 1], end }

  const codePoint = parseInt(hex[0], 16)
  const invalid =
    codePoint === 0 ||
    (codePoint >= 0xd800 && codePoint <= 0xdfff) ||
    codePoint > 0x10ffff
  return { value: invalid ? '\uFFFD' : String.fromCodePoint(codePoint), end }
}

// Reads as long as the characters are allowed. Escaped characters always are
const readCharacters = (string, index, allowed) => {
  let value = ''
  while (index < string.length) {
    if (string[index] === '\\') {
      const escape = readEscape(string, index)
      if (!escape) break
      value += escape.value
      index = escape.end
    } else if (allowed.test(string[index])) {
      value += string[index++]
    } else {
      break
    }
  }
  return { value, end: index }
}

const readIdentifier = (string, index) => {
  const identifier = readCharacters(string, index, /[\w\-\u0080-\uFFFF]/)
  return identifier.end > index ? identifier : null
}

const readString = (string, index) => {
  const quote = string[index]
  const allowed = quote === '"' ? /[^"\n\r\f]/ : /[^'\n\r\f]/
  const { value, end } = readCharacters(string, index + 1, allowed)
  return string[end] === quote ? { value, end: end + 1 } : null
}

// CSS only allows identifiers without quotes. This also accepts values like #a or 1.5
const readUnquotedValue = (string, index) => {
  const value = readCharacters(string, index, /[^\] \n\r\t\f]/)
  return value.end > index ? value : null
}

const skipWhitespace = (string, index) => {
  while (whitespace.test(string[index] || '')) index++
  return index
}

// [name], [prefix|name] or [name operator value i]
const readAttribute = (selector, index) => {
  const attr = {
    prefix: null,
    name: '',
    operator: '*',
    value: '',
    insensitive: false
  }

  index = skipWhitespace(selector, index + 1)
  let name = selector.startsWith('*|', index)
    ? { value: '*', end: index + 1 }
    : readIdentifier(selector, index)
  // `|=` is an operator and not the end of a prefix
  if (name && selector[name.end] === '|' && selector[name.end + 1] !== '=') {
    attr.prefix = name.value
    name = readIdentifier(selector, name.end + 1)
  }
  if (!name) return null
  attr.name = name.value
  index = skipWhitespace(selector, name.end)

  const operator = selector.slice(index, index + 3).match(/^[~|^$*]?=(?!=)/)
  if (operator) {
    attr.operator = operator[0]
    index = skipWhitespace(selector, index + operator[0].length)

    const value = /["']/.test(selector[index] || '')
      ? readString(selector, index)
      : readUnquotedValue(selector, index)
    if (!value) return null
    attr.value = value.value
    index = skipWhitespace(selector, value.end)

    if (/[iI]/.test(selector[index] || '')) {
      attr.insensitive = true
      index = skipWhitespace(selector, index + 1)
    }
  }

  return selector[index] === ']' ? { value: attr, end: index + 1 } : null
}

// :name or :name(argument)
const readPseudo = (selector, index) => {
  const match = selector.slice(index + 1).match(/^[\w-]+/)
  if (!match) return null

  const name = match[0].toLowerCase()
  const start = index + 1 + name.length
  if (selector[start] !== '(') {
    return { value: { name, argument: '' }, end: start }
  }

  // The argument is parsed when it is matched. Only its end is needed here, which
  // is not a parenthesis that is nested, quoted or escaped
  let depth = 0
  let end = start
  while (end < selector.length) {
    const character = selector[end]
    if (character === '\\') {
      end = escapeSequenceEnd(selector, end)
      continue
    }
    if (character === '"' || character === "'") {
      const string = readString(selector, end)
      if (!string) break
      end = string.end
      continue
    }
    end++
    if (character === '(') depth++
    else if (character === ')' && --depth === 0) {
      const argument = selector.slice(start + 1, end - 1)
      return { value: { name, argument }, end }
    }
  }
  throw new InvalidSelectorError(`Unclosed pseudo-class :${name}()`)
}

export const parseCompoundSelector = selector => {
  const compound = { tag: '', id: '', classList: [], attrs: [], pseudos: [] }
  let index = 0

  if (selector.startsWith('*')) {
    compound.tag = '*'
    index = 1
  } else {
    const tag = readIdentifier(selector, 0)
    // An escaped * is not the universal selector and no element has that name
    if (tag && tag.value !== '*') {
      compound.tag = tag.value
      index = tag.end
    }
  }

  while (index < selector.length) {
    let part = null

    switch (selector[index]) {
      case '#':
        part = readIdentifier(selector, index + 1)
        if (!part) break
        if (!compound.id) {
          compound.id = part.value
        } else {
          // Every further id has to match as well, which is the same as [id="value"]
          compound.attrs.push({
            prefix: null,
            name: 'id',
            operator: '=',
            value: part.value,
            insensitive: false
          })
        }
        break
      case '.':
        part = readIdentifier(selector, index + 1)
        if (part) compound.classList.push(part.value)
        break
      case '[':
        part = readAttribute(selector, index)
        if (part) compound.attrs.push(part.value)
        break
      case ':':
        part = readPseudo(selector, index)
        if (part) compound.pseudos.push(part.value)
        break
    }

    if (!part) {
      throw new InvalidSelectorError(
        `Invalid selector: ${selector.slice(index)}`
      )
    }
    index = part.end
  }

  return compound
}

export const parseSelector = (
  selector,
  { forgiving = false, relative = false } = {}
) => {
  selector = String(selector)
  let tokenized
  try {
    tokenized = tokenizeSelector(selector, relative)
  } catch (error) {
    if (forgiving && error instanceof InvalidSelectorError) return []
    throw error
  }

  const queries = []
  for (const pairs of tokenized) {
    try {
      if (!pairs.length) throw new InvalidSelectorError('Empty selector')
      queries.push(
        pairs.map(([relation, compound]) => [
          relation,
          parseCompoundSelector(compound)
        ])
      )
    } catch (error) {
      if (!forgiving || !(error instanceof InvalidSelectorError)) throw error
    }
  }
  return queries
}
