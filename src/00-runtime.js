    /**
     * DSH 自己的图标图元。当前只取原生 `FishLogo`（鲨鱼），
     * 拿不到（别的版本没导出 / 模块没加载）时回落到自带的 `StateDot` 圆点。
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

    /** 运行中动画的负 `animation-delay`，按 1.5s 节拍对齐所有标签。 */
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
    /**
     * 运行中动画的固定相位：只在脚本加载时计算一次。
     * 如果每次 render 都重新调用 `spinnerPhaseMs()`，宿主刷新列表时
     * style 里的 `animation-delay` 会变化，浏览器会重置动画时间轴，
     * 看起来就是鲸尾或底部蓝线「忽然跳回起点」。
     */
    const RUNNING_ANIMATION_PHASE = `${spinnerPhaseMs()}ms`
