import assert from 'node:assert/strict'
import { createSVGDocument, CustomEvent, Event } from '../main-module.js'

describe('Event', () => {
  const dispatch = event => {
    const element = createSVGDocument().createElement('g')
    element.addEventListener(event.type, e => e.preventDefault())
    return element.dispatchEvent(event)
  }

  for (const EventClass of [Event, CustomEvent]) {
    describe(EventClass.name, () => {
      it('can be canceled when created with cancelable: true', () => {
        const event = new EventClass('test', { cancelable: true })

        assert.equal(event.cancelable, true)
        assert.equal(event.defaultPrevented, false)
        assert.equal(dispatch(event), false)
        assert.equal(event.defaultPrevented, true)
      })

      it('ignores preventDefault() when it is not cancelable', () => {
        for (const args of [[], [undefined], [{}], [{ cancelable: false }]]) {
          const event = new EventClass('test', ...args)

          assert.equal(event.cancelable, false)
          assert.equal(dispatch(event), true)
          assert.equal(event.defaultPrevented, false)
        }
      })
    })
  }

  it('accepts null as options', () => {
    assert.equal(new Event('test', null).cancelable, false)
  })
})
