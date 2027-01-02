export class Event {
  constructor(type, props) {
    this.type = type
    this.cancelable = Boolean(props?.cancelable)
    this.defaultPrevented = false
    this.target = null
  }

  preventDefault() {
    if (this.cancelable) {
      this.defaultPrevented = true
    }
  }
}
