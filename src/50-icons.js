    // ── 图标 ──────────────────────────────────────────────────────────────────

    /**
     * 官方「深度求索中」那只鲸鱼尾巴的静态路径。
     *
     * 原样取自 `@deepseek-ai/dsh-client-ui-chat` 的 `RunningWhaleTail`（16×16 视框、1px 描边、
     * `currentColor`）。那边靠一张 APNG 遮罩做动画，这里不需要那份图片：同一条路径 + CSS 摆尾，
     * 在 15px 上看着就是同一只尾巴在摆，而且跟着主题色走。
     */
    const WHALE_TAIL_PATH = 'M8.844 13.742C8.967 12.328 8.45 10.4 8.45 9.65C8.45 8.94 8.88 8.43 9.6 8.43C11.285 8.43 12.106 8.281 12.685 8.104C13.71 7.791 14.585 6.768 15.055 5.945C15.137 5.803 14.99 5.641 14.829 5.671C13.829 5.86 12.828 5.376 11.827 4.978C10.659 4.514 9.491 4.707 8.935 4.876C8.805 4.915 8.658 4.819 8.636 4.686C8.468 3.643 7.405 2.615 5.498 2.238C4.54 2.048 3.748 1.574 3.347 1.202C3.252 1.113 3.088 1.125 3.03 1.242C2.628 2.059 2.168 3.82 5.248 6.115C5.82 6.494 6.31 6.785 6.574 7.637C6.72 8.104 6.157 9.168 6.061 9.368C5.157 11.27 5.089 12.19 4.926 13.742'

    /**
     * 进行中的图标：**官方那只鲸鱼尾巴，蓝色，左右摆**。
     *
     * 语义上它就是「深度求索中」——官方在回复流里用同一只尾巴表示模型正在跑；搬到顶栏上，
     * 一眼就能看出「这个会话在出结果」。摆尾绕尾巴根部来转（左下那截几乎是定点），
     * 所以看着像在游，不像被放在转盘上。所有进行中的标签共享同一个负 `animation-delay`。
     * @param {{size?: number}} props 尺寸。
     * @returns {object} 元素。
     */
    function RunningIcon({ size = 15 }) {
      return h('span', {
        className: 'dsh-stabs__tailWag',
        style: { '--dsh-stabs-phase': RUNNING_ANIMATION_PHASE },
        'aria-hidden': 'true',
      }, h('svg', {
        className: 'dsh-stabs__tail',
        viewBox: '0 0 16 16',
        width: size,
        height: size,
        fill: 'none',
      }, h('path', {
        d: WHALE_TAIL_PATH,
        // 路径是**开口**的（没有 Z）：必须显式 fill:none，否则宿主那边的 `svg{fill}` 规则会把它填成一坨。
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 1,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      })))
    }

    /**
     * 状态圆点：绿 = 已完成未读，黄 = 等待选择。
     *
     * 不是一颗死板的实心圆：外圈一层同色低透明度光环 + 芯部一道内侧高光，深浅色下都有体积感，
     * 但只用 `currentColor` 派生，仍然跟着主题走。
     * @param {{state: string}} props 状态。
     * @returns {object} 元素。
     */
    function StateDot({ state }) {
      return h('span', { className: 'dsh-stabs__dot', 'data-state': state, 'aria-hidden': 'true' },
        h('span', { className: 'dsh-stabs__dotCore' }))
    }

    /**
     * DS 鲨鱼（等待选择与完成态图标）：同一个原生 `FishLogo`，用颜色区分状态。
     *
     *   - 等待选择 → 状态黄（`--dsw-alias-state-warn-primary`）
     *   - 未读 → 状态绿（`--dsw-alias-state-success-primary`）
     *   - 已读 → 主题默认前景色（深色主题下就是白色；浅色主题下是墨色，否则白鱼在白底上看不见）
     *   - 出错 → 状态红（`--dsw-alias-state-error-primary`）
     *
     * 拿不到原生图形时回落到状态圆点，绝不出现「没有图标」的空白。
     * @param {{tone?: 'answer'|'unread'|'read'|'failed'}} props 色调。
     * @returns {object} 元素。
     */
    function FishIcon({ tone = 'read' }) {
      if (NativeFishLogo === null) {
        return h(StateDot, { state: tone === 'answer' ? STATE_ANSWER : tone === 'read' ? STATE_READ : tone === 'failed' ? STATE_FAILED : STATE_UNREAD })
      }
      return h('span', {
        className: `dsh-stabs__fish dsh-stabs__fish--${tone}`,
        'aria-hidden': 'true',
      }, h(NativeFishLogo, { size: 15 }))
    }

    /** 线性图标统一规格：12×12 视框、圆头圆角、1.5 描边。 */
    function glyphProps(extra) {
      return {
        className: 'dsh-stabs__glyph',
        viewBox: '0 0 12 12',
        width: 12,
        height: 12,
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 1.5,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'aria-hidden': 'true',
        ...extra,
      }
    }

    /** 向右的箭头（`>` 下一页）。 */
    function ChevronRightIcon() {
      return h('svg', glyphProps(), h('path', { d: 'M4.5 2.75 L8 6 L4.5 9.25' }))
    }

    /** 向左的箭头（`<` 分页按钮）。 */
    function ChevronLeftIcon() {
      return h('svg', glyphProps(), h('path', { d: 'M7.5 2.75 L4 6 L7.5 9.25' }))
    }

    /** 向下的箭头（`∨` 按钮）。 */
    function ChevronDownIcon() {
      return h('svg', glyphProps(), h('path', { d: 'M2.75 4.75 L6 8 L9.25 4.75' }))
    }

    /** 关闭标记（标签上的 ×）。 */
    function CloseIcon() {
      return h('svg', glyphProps({ 'stroke-width': 1.4 }), h('path', { d: 'M3.25 3.25 L8.75 8.75 M8.75 3.25 L3.25 8.75' }))
    }

    /**
     * 竖直的圆头图钉，采用 Material Symbols Rounded 的 keep 造型：
     * 圆角头部、收腰、展开的底座和向下的针尖，比斜向图钉更安静，也更适合 DSH 的线性图标风格。
     */
    const PIN_OUTLINE_PATH = 'M640-760v280l68 68q6 6 9 13.5t3 15.5v23q0 17-11.5 28.5T680-320H520v223q0 8-3 15.5T508-68l-14 14q-6 6-14 6t-14-6l-14-14q-6-6-9-13.5T440-97v-223H280q-17 0-28.5-11.5T240-360v-23q0-8 3-15.5t9-13.5l68-68v-280q-17 0-28.5-11.5T280-800q0-17 11.5-28.5T320-840h320q17 0 28.5 11.5T680-800q0 17-11.5 28.5T640-760ZM354-400h252l-46-46v-314H400v314l-46 46Zm126 0Z'
    const PIN_FILLED_PATH = 'M640-760v280l68 68q6 6 9 13.5t3 15.5v23q0 17-11.5 28.5T680-320H520v223q0 8-3 15.5T508-68l-14 14q-6 6-14 6t-14-6l-14-14q-6-6-9-13.5T440-97v-223H280q-17 0-28.5-11.5T240-360v-23q0-8 3-15.5t9-13.5l68-68v-280q-17 0-28.5-11.5T280-800q0-17 11.5-28.5T320-840h320q17 0 28.5 11.5T680-800q0 17-11.5 28.5T640-760Z'

    /**
     * 标签内的置顶图钉：未置顶是空心，已置顶是实心；悬停时替换状态图标，已置顶标签上也会常驻一个小图钉。
     * @param {{filled?: boolean}} props 是否已置顶。
     * @returns {object} 元素。
     */
    function PinIcon({ filled = false } = {}) {
      const props = {
        className: 'dsh-stabs__glyph dsh-stabs__pinGlyph',
        viewBox: '0 -960 960 960',
        width: 12,
        height: 12,
        fill: 'currentColor',
        'aria-hidden': 'true',
      }
      return h('svg', props, h('path', { d: filled ? PIN_FILLED_PATH : PIN_OUTLINE_PATH }))
    }

    /**
     * 置顶分组的分割线图标：比标签内图钉更大，使用空心轮廓，
     * 与标签内的小实心图钉区分；颜色继承分割线的中性色。
     * @returns {object} 元素。
     */
    function PinnedGroupIcon() {
      return h('svg', {
        className: 'dsh-stabs__glyph dsh-stabs__pinnedGroupGlyph',
        viewBox: '0 -960 960 960',
        width: 16,
        height: 16,
        fill: 'currentColor',
        'aria-hidden': 'true',
      },
      h('path', { d: PIN_OUTLINE_PATH }))
    }

    /**
     * 按状态选图标：进行中转圈、等待选择黄鲨鱼、已完成未读绿鲨鱼、已完成已读默认色鲨鱼，出错红鲨鱼。
     * @param {{state: string, size?: number}} props 状态与尺寸。
     * @returns {object} 元素。
     */
    function StateIcon({ state, size }) {
      if (state === STATE_RUNNING) return h(RunningIcon, { size: size ?? 15 })
      if (state === STATE_ANSWER) return h(FishIcon, { tone: 'answer' })
      if (state === STATE_FAILED) return h(FishIcon, { tone: 'failed' })
      if (state === STATE_UNREAD) return h(FishIcon, { tone: 'unread' })
      if (state === STATE_READ) return h(FishIcon, { tone: 'read' })
      return h(StateDot, { state })
    }
