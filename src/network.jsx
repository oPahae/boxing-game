export class NetClient {
  constructor(token, handlers) {
    this.handlers = handlers
    this.queue = []
    this.closed = false
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws'
    this.ws = new WebSocket(proto + '://' + window.location.host + '/ws?token=' + encodeURIComponent(token))
    this.ws.onopen = () => {
      this.queue.forEach((m) => this.ws.send(m))
      this.queue = []
    }
    this.ws.onmessage = (e) => {
      let m = null
      try {
        m = JSON.parse(e.data)
      } catch (err) {
        return
      }
      if (m && this.handlers.message) this.handlers.message(m)
    }
    this.ws.onclose = () => {
      if (!this.closed && this.handlers.close) this.handlers.close()
    }
  }

  send(obj) {
    const data = JSON.stringify(obj)
    if (this.ws.readyState === 1) this.ws.send(data)
    else if (this.ws.readyState === 0) this.queue.push(data)
  }

  close() {
    this.closed = true
    try {
      this.ws.close()
    } catch (e) {
      return
    }
  }
}
