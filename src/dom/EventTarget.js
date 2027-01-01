const $ = Symbol('private properties')

export class EventTarget {
  constructor() {
    this[$] = {}
    this[$].listeners = {}
  }

  addEventListener(type, callback) {
    if (!(type in this[$].listeners)) {
      this[$].listeners[type] = []
    }
    this[$].listeners[type].push({ callback, removed: false })
  }

  dispatchEvent(event) {
    if (!(event.type in this[$].listeners)) {
      return true
    }

    var stack = this[$].listeners[event.type]
    event.target = this

    // Listeners can add and remove listeners, so walk a copy and leave out the
    // ones that were removed before their turn.
    stack.slice().forEach(function ({ callback, removed }) {
      if (!removed) callback(event)
    })

    return !event.defaultPrevented
  }

  removeEventListener(type, callback) {
    if (!(type in this[$].listeners)) {
      return
    }

    var stack = this[$].listeners[type]
    for (var i = 0, il = stack.length; i < il; i++) {
      if (stack[i].callback === callback) {
        stack[i].removed = true
        stack.splice(i, 1)
        return
      }
    }
  }
}
