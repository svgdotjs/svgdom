import assert from 'node:assert/strict'
import { createSVGDocument } from '../main-module.js'
import { Event } from '../src/dom/Event.js'

describe('EventTarget', () => {
  it('does not skip the next listener when one removes itself', () => {
    const document = createSVGDocument()
    const element = document.createElement('g')
    const calls = []

    const first = () => {
      calls.push('first')
      element.removeEventListener('test', first)
    }
    const second = () => {
      calls.push('second')
    }
    const third = () => {
      calls.push('third')
    }

    element.addEventListener('test', first)
    element.addEventListener('test', second)
    element.addEventListener('test', third)

    element.dispatchEvent(new Event('test'))
    assert.deepEqual(calls, ['first', 'second', 'third'])

    element.dispatchEvent(new Event('test'))
    assert.deepEqual(calls, ['first', 'second', 'third', 'second', 'third'])
  })

  it('does not call a listener removed before its turn', () => {
    const document = createSVGDocument()
    const element = document.createElement('g')
    const calls = []

    const second = () => {
      calls.push('second')
    }
    const first = () => {
      calls.push('first')
      element.removeEventListener('test', second)
    }
    const third = () => {
      calls.push('third')
    }

    element.addEventListener('test', first)
    element.addEventListener('test', second)
    element.addEventListener('test', third)

    element.dispatchEvent(new Event('test'))
    assert.deepEqual(calls, ['first', 'third'])
  })

  it('runs listeners added or re-added during dispatch next time', () => {
    const document = createSVGDocument()
    const element = document.createElement('g')
    const calls = []

    const added = () => {
      calls.push('added')
    }
    const readded = () => {
      calls.push('readded')
    }
    let once = true
    const first = () => {
      calls.push('first')
      if (once) {
        once = false
        element.removeEventListener('test', readded)
        element.addEventListener('test', readded)
        element.addEventListener('test', added)
      }
    }

    element.addEventListener('test', first)
    element.addEventListener('test', readded)

    element.dispatchEvent(new Event('test'))
    assert.deepEqual(calls, ['first'])

    element.dispatchEvent(new Event('test'))
    assert.deepEqual(calls, ['first', 'first', 'readded', 'added'])
  })
})
