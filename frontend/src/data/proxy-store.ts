import { createSeedCase, type ProxyCaseState } from '@/domain/proxy-signoff'

/**
 * 年度代理签审案例文档的本地持久化。
 * 与通用 entries（eco-monitor:entries）分开存放，避免 2800 条压测数据
 * 覆盖签审场景；键名带版本，便于后续结构升级。
 */
const PROXY_CASE_KEY = 'eco-monitor:proxy-case:v1'

let cache: ProxyCaseState | null = null

function cloneSeed(): ProxyCaseState {
  return JSON.parse(JSON.stringify(createSeedCase())) as ProxyCaseState
}

export function loadProxyCase(): ProxyCaseState {
  if (cache !== null) return cache
  const seed = cloneSeed()
  if (typeof window === 'undefined' || !window.localStorage) {
    cache = seed
    return cache
  }
  const raw = window.localStorage.getItem(PROXY_CASE_KEY)
  if (!raw) {
    cache = seed
    try {
      window.localStorage.setItem(PROXY_CASE_KEY, JSON.stringify(cache))
    } catch {
      // 存储不可用时仅保留内存态
    }
    return cache
  }
  try {
    cache = JSON.parse(raw) as ProxyCaseState
    if (!cache || cache.version !== 1 || !Array.isArray(cache.sheets)) {
      cache = seed
    }
    return cache
  } catch {
    cache = seed
    return cache
  }
}

export function saveProxyCase(state: ProxyCaseState): void {
  cache = state
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(PROXY_CASE_KEY, JSON.stringify(state))
    } catch {
      // 配额或隐私模式下静默退化为内存态
    }
  }
}

export function resetProxyCase(): ProxyCaseState {
  const state = cloneSeed()
  saveProxyCase(state)
  return state
}

export function proxyCaseStorageKey(): string {
  return PROXY_CASE_KEY
}
