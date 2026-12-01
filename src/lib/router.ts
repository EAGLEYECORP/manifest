import { useSyncExternalStore } from 'react'

export interface Route {
  path: string
  params: URLSearchParams
}

function parse(): Route {
  const h = location.hash.replace(/^#\/?/, '')
  const [path, query = ''] = h.split('?')
  return { path: path || 'home', params: new URLSearchParams(query) }
}

let current = parse()
const subs = new Set<() => void>()
window.addEventListener('hashchange', () => {
  current = parse()
  subs.forEach((s) => s())
  window.scrollTo(0, 0)
})

export function useRoute(): Route {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      return () => subs.delete(cb)
    },
    () => current,
  )
}

export function go(to: string) {
  location.hash = '/' + to.replace(/^\/?#?\/?/, '')
}
