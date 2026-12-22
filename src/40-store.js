    // ── 小工具 ────────────────────────────────────────────────────────────────

    /**
     * 新建一个可订阅快照仓库（`useSyncExternalStore` 的形状）。
     * @param {unknown} initial 初始快照。
     * @returns {{getSnapshot: () => unknown, subscribe: (fn: () => void) => () => void, set: (next: unknown) => void}} 仓库。
     */
    function createStore(initial) {
      let value = initial
      const listeners = new Set()
      return {
        getSnapshot: () => value,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        set: (next) => {
          if (next === value) return
          value = next
          for (const listener of [...listeners]) {
            try {
              listener()
            } catch (error) {
              console.warn(`[${NS}] 订阅者回调失败`, error)
            }
          }
        },
      }
    }

    /**
     * 读一份 localStorage JSON。
     * @param {string} key 键。
     * @param {unknown} fallback 缺失 / 坏值时的回落。
     * @returns {unknown} 读到的值。
     */
    function readJson(key, fallback) {
      try {
        const raw = window.localStorage.getItem(key)
        if (raw === null || raw === '') return fallback
        return JSON.parse(raw)
      } catch {
        return fallback
      }
    }

    /**
     * 写一份 localStorage JSON（失败只记日志：隐私模式 / 配额满时不该炸掉界面）。
     * @param {string} key 键。
     * @param {unknown} value 值。
     * @returns {void}
     */
    function writeJson(key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value))
      } catch (error) {
        console.warn(`[${NS}] 写入 localStorage 失败：${key}`, error)
      }
    }

    /** `useSyncExternalStore`，老 React 上退化成 useState + effect。 */
    const useSyncExternalStore = typeof React.useSyncExternalStore === 'function'
      ? React.useSyncExternalStore
      : (subscribe, getSnapshot) => {
        const [value, setValue] = React.useState(getSnapshot)
        React.useEffect(() => {
          const unsubscribe = subscribe(() => { setValue(getSnapshot()) })
          return typeof unsubscribe === 'function' ? unsubscribe : undefined
        }, [subscribe, getSnapshot])
        return value
      }

    /** 当前语言 id：优先 locale 服务，其次 navigator.language。 */
    function currentLanguage(ctx) {
      try {
        const locale = ctx.get?.('locale')
        const active = locale?.getSnapshot?.()?.active ?? locale?.getLocale?.()?.active
        if (typeof active === 'string' && active !== '') return active
      } catch {
        /* 忽略：回落到 navigator */
      }
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') return navigator.language
      } catch {
        /* 忽略 */
      }
      return 'zh'
    }