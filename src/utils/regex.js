// splits a transformation chain
export const transforms = /\)\s*,?\s*/

// Find all numbers in a list, they do not need a separator (e.g. 10-20)
export const numbers = /[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?/gi

// Keep units and invalid entries so text offsets stay aligned with their characters
export const lengths = new RegExp(`${numbers.source}[a-z%]*|[^\\s,]+`, 'gi')

// matches the rem unit of a length
export const rem = /rem\s*$/i
