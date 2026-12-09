// Must be the first import of the entry file. Installs the globals Trove's
// logic and its dependencies expect, before any of them evaluate.

// Importing the renderer installs the NitroUI runtime (timers, fetch, URL).
import 'nitro-ui-renderer'
import { Crypto } from 'app-crypto'

import { StandardWebSocket } from './platform/WebSocket'

/** The subset of Web Crypto installed below. */
type WebCrypto = {
  randomUUID(): string
  getRandomValues<T extends ArrayBufferView>(array: T): T
  subtle: {
    digest(algorithm: string | { name: string }, data: ArrayBuffer | ArrayBufferView): Promise<ArrayBuffer>
  }
}

declare global {
  // eslint-disable-next-line no-var
  var crypto: WebCrypto
}

type MutableGlobals = {
  window?: unknown
  global?: unknown
  crypto?: WebCrypto
  WebSocket?: unknown
}

const globals = globalThis as MutableGlobals

// TanStack Query treats a missing `window` as a server: retries drop to 0 and
// stale and refetch timers never start (NitroUI PR #713). Hermes has no
// `document`, so this does not make Supabase think it is in a browser.
globals.window ??= globalThis
globals.global ??= globalThis

// Supabase's client constructor throws when no standard WebSocket exists.
globals.WebSocket ??= StandardWebSocket

function sha256(data: ArrayBuffer | ArrayBufferView): ArrayBuffer {
  if (data instanceof ArrayBuffer) return Crypto.sha256(data)
  const view = new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
  return Crypto.sha256(view.slice().buffer)
}

// NitroUI has no `crypto` global. Supabase auth and Trove's token code need it.
globals.crypto ??= {
  randomUUID(): string {
    return Crypto.randomUUID()
  },
  getRandomValues<T extends ArrayBufferView>(array: T): T {
    const random = new Uint8Array(Crypto.getRandomBytes(array.byteLength))
    new Uint8Array(array.buffer, array.byteOffset, array.byteLength).set(random)
    return array
  },
  subtle: {
    async digest(algorithm: string | { name: string }, data: ArrayBuffer | ArrayBufferView): Promise<ArrayBuffer> {
      const name = typeof algorithm === 'string' ? algorithm : algorithm.name
      if (name.toUpperCase() !== 'SHA-256') {
        throw new Error(`crypto.subtle.digest: ${name} is not supported, only SHA-256.`)
      }
      return sha256(data)
    },
  },
}
