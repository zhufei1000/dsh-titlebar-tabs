    /**
     * DSH 自己的状态原子（`StateDot` 里含原生转圈）。
     *
     * 拿到就用它——转圈的手感、相位、深浅色处理都跟侧栏/工具行完全一致，用户看到的是同一个
     * 加载图标，不是「仿的」。拿不到（别的版本没导出 / 模块没加载）就回落到下面自带的实现，
     * 那份是照它的几何与 1.5s 周期写的，只是没有共享相位时钟。
     */
    const NativePrimitives = (() => {
      try {
        return require('@deepseek-ai/dsh-client-ui-primitives')
      } catch (error) {
        console.warn('[dsh-titlebar-tabs] 原生图标原子不可用，回落到自带图标', error)
        return null
      }
    })()
    /**
     * 原生鱼形 `FishLogo`（DS 的鲨鱼标志）。
     *
     * 它内部就是 `<path fill="currentColor">`，所以外层给 `color` 就能染色：
     * 未读用状态绿，已读用主题的默认前景色（深色主题下即白色），一处图形两种状态。
     */
    const NativeFishLogo = typeof NativePrimitives?.FishLogo === 'function' ? NativePrimitives.FishLogo : null

    /**
     * 全局相位：所有转圈都踩同一个 1.5s 的节拍。
     * 原生实现内部有相位时钟；回落实现用负的 `animation-delay` 对齐到同一个节拍，
     * 这样后出现的图标不会从 0° 单独起步，看起来才像「同一套 UI」。
     */
    const SPINNER_PERIOD_MS = 1500
    const spinnerPhaseMs = () => {
      try {
        const now = typeof performance === 'object' && typeof performance?.now === 'function'
          ? performance.now()
          : Date.now()
        return -(Math.round(now) % SPINNER_PERIOD_MS)
      } catch {
        return 0
      }
    }