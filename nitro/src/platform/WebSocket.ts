// A WHATWG-shaped WebSocket over nitro-networking's listener-based socket.
//
// NitroUI installs no global WebSocket, and its own class has no readyState,
// onmessage or addEventListener, so libraries written for the web standard
// (Supabase realtime among them) cannot use it directly. Supabase's client
// constructor throws without a WebSocket, even when realtime is never used.

import { WebSocket as NativeWebSocket } from 'nitro-networking'

type SocketEvent = {
  type: string
  target: StandardWebSocket
  data?: string | ArrayBuffer
  message?: string
  code?: number
  reason?: string
  wasClean?: boolean
}
type Listener = (event: SocketEvent) => void
type EventName = 'open' | 'message' | 'error' | 'close'

export class StandardWebSocket {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSING = 2
  static readonly CLOSED = 3
  readonly CONNECTING = 0
  readonly OPEN = 1
  readonly CLOSING = 2
  readonly CLOSED = 3

  readonly url: string
  readonly protocol = ''
  readonly extensions = ''
  readonly bufferedAmount = 0
  binaryType: 'arraybuffer' | 'blob' = 'arraybuffer'
  readyState: number = StandardWebSocket.CONNECTING

  onopen: Listener | null = null
  onmessage: Listener | null = null
  onerror: Listener | null = null
  onclose: Listener | null = null

  private readonly socket: NativeWebSocket
  private readonly listeners: Record<EventName, Set<Listener>> = {
    open: new Set(),
    message: new Set(),
    error: new Set(),
    close: new Set(),
  }

  constructor(url: string | { toString(): string }, _protocols?: string | string[]) {
    this.url = String(url)
    this.socket = new NativeWebSocket(this.url)
    this.socket.addOnOpenedListener(() => {
      this.readyState = StandardWebSocket.OPEN
      this.dispatch('open', {})
    })
    this.socket.addOnMessageReceivedListener((data) => {
      this.dispatch('message', { data })
    })
    this.socket.addOnErrorListener((error) => {
      this.dispatch('error', { message: String(error) })
    })
    this.socket.addOnClosedListener(() => {
      const wasOpen = this.readyState === StandardWebSocket.OPEN || this.readyState === StandardWebSocket.CLOSING
      this.readyState = StandardWebSocket.CLOSED
      // The native socket reports no close code; 1000 is a normal closure and
      // 1006 the standard "closed abnormally" for a connection that never opened.
      this.dispatch('close', { code: wasOpen ? 1000 : 1006, reason: '', wasClean: wasOpen })
    })
  }

  addEventListener(type: EventName, listener: Listener): void {
    this.listeners[type]?.add(listener)
  }

  removeEventListener(type: EventName, listener: Listener): void {
    this.listeners[type]?.delete(listener)
  }

  send(data: string | ArrayBuffer | ArrayBufferView): void {
    if (this.readyState === StandardWebSocket.CONNECTING) {
      throw new Error('WebSocket.send: the connection is still opening.')
    }
    if (this.readyState !== StandardWebSocket.OPEN) return
    const payload =
      typeof data === 'string' || data instanceof ArrayBuffer
        ? data
        : new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice().buffer
    this.socket.send(payload).catch((error: unknown) => {
      this.dispatch('error', { message: String(error) })
    })
  }

  close(_code?: number, _reason?: string): void {
    if (this.readyState === StandardWebSocket.CLOSED) return
    this.readyState = StandardWebSocket.CLOSING
    this.socket.close()
  }

  private dispatch(type: EventName, detail: Omit<SocketEvent, 'type' | 'target'>): void {
    const event: SocketEvent = { type, target: this, ...detail }
    const handler = this[`on${type}`]
    if (handler !== null) handler(event)
    for (const listener of this.listeners[type]) listener(event)
  }
}
