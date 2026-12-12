import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BUNDLED_DAILY_LIMIT,
  bundledLimitReached,
  bundledUsesToday,
  currentApiKey,
  currentApiKeys,
  rotatedKeys,
  useSettings
} from './settings'

const k1 = 'AQtestkey1111111111'
const k2 = 'AQtestkey2222222222'
const k3 = 'AIzaTestKey3333333333'

function reset() {
  useSettings.setState({
    apiKeys: [],
    activeKeyIndex: 0,
    model: 'gemini-3.5-flash',
    bundledUsageDate: new Date().toISOString().slice(0, 10),
    bundledUsageCount: 0
  })
}

afterEach(() => {
  reset()
  vi.useRealTimers()
})

describe('rotatedKeys', () => {
  it('starts at the active index and wraps around', () => {
    expect(rotatedKeys([k1, k2, k3], 0)).toEqual([k1, k2, k3])
    expect(rotatedKeys([k1, k2, k3], 1)).toEqual([k2, k3, k1])
    expect(rotatedKeys([k1, k2, k3], 2)).toEqual([k3, k1, k2])
  })

  it('dedupes and trims keys', () => {
    expect(rotatedKeys([` ${k1} `, k1, '', k2], 0)).toEqual([k1, k2])
  })
})

describe('multi-key settings store', () => {
  it('adds keys, activates the newest, and dedupes repeats', () => {
    reset()
    expect(useSettings.getState().addApiKey(k1)).toBe(true)
    expect(useSettings.getState().addApiKey(k2)).toBe(true)
    expect(useSettings.getState().addApiKey(k3)).toBe(true)
    expect(currentApiKey()).toBe(k3)
    expect(currentApiKeys()).toEqual([k3, k1, k2])

    expect(useSettings.getState().addApiKey(k1)).toBe(false)
    expect(useSettings.getState().apiKeys).toEqual([k1, k2, k3])
    expect(currentApiKey()).toBe(k1)
  })

  it('removing the active key falls back to the next key', () => {
    reset()
    useSettings.getState().addApiKey(k1)
    useSettings.getState().addApiKey(k2)
    useSettings.setState({ activeKeyIndex: 0 })
    useSettings.getState().removeApiKey(0)
    expect(useSettings.getState().apiKeys).toEqual([k2])
    expect(currentApiKey()).toBe(k2)
  })

  it('marking a successful key active reorders rotation', () => {
    reset()
    useSettings.getState().addApiKey(k1)
    useSettings.getState().addApiKey(k2)
    useSettings.getState().addApiKey(k3)
    useSettings.setState({ activeKeyIndex: 0 })
    useSettings.getState().setActiveKeyValue(k2)
    expect(currentApiKeys()).toEqual([k2, k3, k1])
    expect(currentApiKeys(k1)).toEqual([k1, k2, k3])
  })
})

describe('built-in key daily usage', () => {
  it('counts records and resets on a new day', () => {
    reset()
    useSettings.getState().recordBundledUse()
    expect(bundledUsesToday()).toBe(1)
    useSettings.getState().recordBundledUse()
    expect(bundledUsesToday()).toBe(2)

    for (let i = 2; i < BUNDLED_DAILY_LIMIT; i++) useSettings.getState().recordBundledUse()
    expect(bundledUsesToday()).toBe(BUNDLED_DAILY_LIMIT)
    // No bundled key is configured in tests, so the limit gate stays off.
    expect(bundledLimitReached()).toBe(false)

    useSettings.setState({ bundledUsageDate: '2000-01-01', bundledUsageCount: 99 })
    expect(bundledUsesToday()).toBe(0)
    useSettings.getState().recordBundledUse()
    expect(bundledUsesToday()).toBe(1)
  })
})
