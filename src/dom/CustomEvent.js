import { Event } from './Event.js'
export class CustomEvent extends Event {
  constructor(name, props = {}) {
    super(name, props)
    this.detail = props.detail || null
  }
}
