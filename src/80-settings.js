    // ── 插件详情页的设置区块 ───────────────────────────────────────────────────

    /** 徽章图标：内联 SVG，不依赖外网图片，深浅主题都跟着 currentColor 走。 */
    const BADGE_ICONS = {
      npm: h('svg', { viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': 'true' },
        h('path', { d: 'M1.763 0C.786 0 0 .786 0 1.763v20.474C0 23.214.786 24 1.763 24h20.474c.977 0 1.763-.786 1.763-1.763V1.763C24 .786 23.214 0 22.237 0zM5.13 5.323l13.837.019-.009 13.836h-3.464l.01-10.382h-3.456L12.04 19.17H5.113z' })),
      stars: h('svg', { viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': 'true' },
        h('path', { d: 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12' })),
      dshfind: h('svg', { viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': 'true' },
        h('path', { d: 'M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2z' })),
    }

    /** 徽章计数格式：0 → "0"，241 → "241"，5600 → "5.6k"，1400000 → "1.4M"。 */
    function formatBadgeCount(value) {
      if (value === undefined) return '…'
      if (value === null || typeof value !== 'number' || !Number.isFinite(value) || value < 0) return '—'
      if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`
      if (value >= 1000) return `${(value / 1000).toFixed(1)}k`
      return String(Math.round(value))
    }

    /** 解析 `0.6.2` / `v0.6.2`；无法解析时返回 null。 */
    function versionParts(value) {
      if (typeof value !== 'string') return null
      const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/i.exec(value.trim())
      if (match === null) return null
      return {
        core: [Number(match[1]), Number(match[2]), Number(match[3])],
        prerelease: match[4] ?? '',
      }
    }

    /**
     * 远端版本是否比当前版本新。只用于设置卡片的「可更新」提示；
     * 解析失败返回 false，不把网络字符串当成有效版本。
     */
    function isNewerVersion(candidate, current) {
      const next = versionParts(candidate)
      const now = versionParts(current)
      if (next === null || now === null) return false
      for (let index = 0; index < 3; index += 1) {
        if (next.core[index] !== now.core[index]) return next.core[index] > now.core[index]
      }
      if (next.prerelease === now.prerelease) return false
      // 稳定版比同一核心版本的预发布版新；其余预发布标签不用于这个提示。
      return next.prerelease === ''
    }

    /** 数字 / 版本字符串都算有效值（更新提示用字符串，下载量和 Stars 用数字）。 */
    function hasStatValue(value) {
      if (typeof value === 'number') return Number.isFinite(value)
      return typeof value === 'string' && value !== ''
    }

    /**
     * 生成设置面板组件（挂在 `plugins.bundle.config`，key = 包名）。
     * @param {object} deps 依赖：配置仓库、写入配置、文案。
     * @returns {Function} 组件。
     */
    function createSettingsPanel(deps) {
      const { configStore, langStore, setConfig } = deps
      function SettingsPanel() {
        const config = useSyncExternalStore(configStore.subscribe, configStore.getSnapshot)
        // 语言切换时重渲染，让 t() 重新取当前语言；配置本身没有变。
        useSyncExternalStore(langStore.subscribe, langStore.getSnapshot)
        const t = deps.translate()
        const [stats, setStats] = React.useState({ npm: undefined, stars: undefined, latest: undefined })
        React.useEffect(() => {
          let alive = true
          const cached = readJson(STATS_CACHE_KEY, null)
          const cachedObject = cached !== null && typeof cached === 'object' ? cached : null
          const fresh = cachedObject !== null
            && Number.isFinite(cached.at)
            && Date.now() - cached.at <= STATS_CACHE_TTL
            && Number.isFinite(cached.npm)
            && Number.isFinite(cached.stars)
            && (typeof cached.latest === 'string' || cached.latest === null)
          if (cachedObject !== null) {
            setStats((prev) => ({
              npm: Number.isFinite(cachedObject.npm) ? cachedObject.npm : prev.npm,
              stars: Number.isFinite(cachedObject.stars) ? cachedObject.stars : prev.stars,
              latest: typeof cachedObject.latest === 'string'
                ? cachedObject.latest
                : cachedObject.latest === null ? null : prev.latest,
            }))
          }
          if (fresh) {
            return () => { alive = false }
          }
          if (Date.now() - lastStatsFailureAt < STATS_FAILURE_BACKOFF_MS) {
            // 失败退避期间不重打接口；有旧值继续显示，没有旧值显示占位符。
            setStats((prev) => ({
              npm: Number.isFinite(prev.npm) ? prev.npm : null,
              stars: Number.isFinite(prev.stars) ? prev.stars : null,
              latest: typeof prev.latest === 'string' ? prev.latest : null,
            }))
            return () => { alive = false }
          }
          const controllers = new Set()
          const persist = (key, value) => {
            const current = readJson(STATS_CACHE_KEY, null)
            const base = current !== null && typeof current === 'object' ? current : {}
            writeJson(STATS_CACHE_KEY, { ...base, at: Date.now(), [key]: value })
          }
          const load = async (url, key, pick, accept = (value) => typeof value === 'number' && Number.isFinite(value)) => {
            const controller = typeof AbortController === 'function' ? new AbortController() : null
            const timer = controller === null
              ? null
              : window.setTimeout(() => controller.abort(), STATS_TIMEOUT_MS)
            if (controller !== null) controllers.add(controller)
            try {
              const response = await fetch(url, {
                headers: { Accept: 'application/json' },
                signal: controller?.signal,
              })
              if (!response.ok) throw new Error('bad status')
              const data = await response.json()
              const value = pick(data)
              if (!alive || !accept(value)) return
              lastStatsFailureAt = 0
              setStats((prev) => ({ ...prev, [key]: value }))
              persist(key, value)
            } catch {
              // 组件卸载时 cleanup 会 abort 在途请求，这不是接口失败，不能触发 30s 退避。
              if (!alive) return
              lastStatsFailureAt = Date.now()
              if (alive) {
                // 失败不写缓存；保留上一次成功值，没有旧值时显示占位符。
                setStats((prev) => (hasStatValue(prev[key]) ? prev : { ...prev, [key]: null }))
              }
            } finally {
              if (timer !== null) window.clearTimeout(timer)
              if (controller !== null) controllers.delete(controller)
            }
          }
          load(npmDownloadsApiUrl(), 'npm', (data) => data?.downloads)
          load(GITHUB_API, 'stars', (data) => data?.stargazers_count)
          load(NPM_LATEST_VERSION_API, 'latest', (data) => data?.version, (value) => typeof value === 'string' && value !== '')
          return () => {
            alive = false
            for (const controller of controllers) controller.abort()
          }
        }, [])
        const visibleOptions = []
        for (let n = MIN_VISIBLE_TABS; n <= MAX_VISIBLE_TABS; n += 1) {
          visibleOptions.push(h('option', { key: n, value: String(n) }, t('cfg.unit', { n })))
        }
        const doneOptions = []
        for (let n = MIN_DONE_LIMIT; n <= MAX_DONE_LIMIT; n += 1) {
          doneOptions.push(h('option', { key: n, value: String(n) }, t('cfg.unit', { n })))
        }
        const historyOptions = []
        for (let n = MIN_HISTORY_DAYS; n <= MAX_HISTORY_DAYS; n += 1) {
          historyOptions.push(h('option', { key: n, value: String(n) }, t('cfg.days', { n })))
        }
        const captionOptions = CAPTION_CHOICES.map((id) => h('option', { key: id, value: id },
          id === 'none' ? t('cfg.captionNone') : t(`caption.${id}`)))
        const fontSizeOptions = [h('option', { key: 'follow', value: '0' }, t('cfg.fontSizeFollow'))]
        for (let n = MIN_FONT_SIZE; n <= MAX_FONT_SIZE; n += 1) {
          fontSizeOptions.push(h('option', { key: n, value: String(n) }, t('cfg.px', { n })))
        }
        const updateVersion = typeof stats.latest === 'string' && isNewerVersion(stats.latest, PLUGIN_VERSION)
          ? stats.latest.trim().replace(/^v/i, '')
          : null
        /**
         * 颜色设置行：原生取色器 + 十六进制值 + 「恢复默认」按钮。
         * 取色器负责挑任意颜色；恢复按钮只在偏离默认色时可点。
         */
        const colorRow = (key, value, fallback) => {
          const fieldLabel = t(`cfg.${key}`)
          return h('div', { className: 'dsh-stabs-cfg__row' },
          h('span', { className: 'dsh-stabs-cfg__label' }, fieldLabel),
          h('span', { className: 'dsh-stabs-cfg__hint' }, t(`cfg.${key}Hint`)),
          h('div', { className: 'dsh-stabs-cfg__colorRow' },
            h('input', {
              className: 'dsh-stabs-cfg__color',
              type: 'color',
              value,
              'aria-label': fieldLabel,
              'data-config-key': key,
              onChange: (event) => { setConfig({ [key]: event.target.value }) },
            }),
            h('span', { className: 'dsh-stabs-cfg__hex' }, value),
            h('button', {
              type: 'button',
              className: 'dsh-stabs-cfg__reset',
              disabled: value === fallback,
              title: `${t('cfg.resetTitle')}：${fieldLabel}`,
              'aria-label': `${t('cfg.reset')} ${fieldLabel}`,
              'data-reset-key': key,
              onClick: () => { setConfig({ [key]: fallback }) },
            }, t('cfg.reset'))))
        }
        /** 插件信息卡的一行：左边标签，中间地址，右边外链箭头；整行可点。 */
        const infoLink = (label, value, href) => h('a', {
          className: 'dsh-stabs-cfg__link',
          href,
          target: '_blank',
          rel: 'noreferrer',
          title: href,
        },
        h('span', { className: 'dsh-stabs-cfg__linkLabel' }, label),
        h('span', { className: 'dsh-stabs-cfg__linkValue' }, value),
        h('span', { className: 'dsh-stabs-cfg__linkArrow', 'aria-hidden': 'true' }, '↗'))
        /** 盾牌式徽章：左半标签 + 右半计数，整枚可点；数据加载中显示 …，失败显示 —。 */
        const badgeLink = (kind, href, title, label, value) => h('a', {
          className: `dsh-stabs-cfg__badge dsh-stabs-cfg__badge--${kind}`,
          href,
          target: '_blank',
          rel: 'noreferrer',
          title,
        },
        h('span', { className: 'dsh-stabs-cfg__badgeSide' },
          h('span', { className: 'dsh-stabs-cfg__badgeIcon' }, BADGE_ICONS[kind]),
          label),
        h('span', { className: 'dsh-stabs-cfg__badgeSide dsh-stabs-cfg__badgeSide--value' }, value))
        return h(React.Fragment, null,
          h('div', { className: 'dsh-stabs-cfg' },
            h('h4', { className: 'dsh-stabs-cfg__title' }, t('cfg.title')),
            h('div', { className: 'dsh-stabs-cfg__about' },
              h('div', { className: 'dsh-stabs-cfg__aboutHead' },
                h('span', { className: 'dsh-stabs-cfg__aboutTitle' }, t('cfg.about')),
                h('a', {
                  className: 'dsh-stabs-cfg__aboutHint',
                  href: ISSUES_URL,
                  target: '_blank',
                  rel: 'noreferrer',
                  title: ISSUES_URL,
                }, t('cfg.aboutHint'))),
              h('div', { className: 'dsh-stabs-cfg__badges' },
                badgeLink('npm', NPM_URL, t('cfg.badgeNpmTitle'), t('cfg.badgeNpm'), formatBadgeCount(stats.npm)),
                badgeLink('stars', REPO_URL, t('cfg.badgeStarsTitle'), t('cfg.badgeStars'), formatBadgeCount(stats.stars)),
                badgeLink('dshfind', t('cfg.dshfindUrl'), t('cfg.dshfindUrl'), t('cfg.dshfind'), t('cfg.dshfindValue'))),
              h('div', { className: 'dsh-stabs-cfg__versionRow' },
                h('span', { className: 'dsh-stabs-cfg__version' }, t('cfg.version', { version: PLUGIN_VERSION })),
                updateVersion === null
                  ? null
                  : h('a', {
                    className: 'dsh-stabs-cfg__update',
                    href: NPM_URL,
                    target: '_blank',
                    rel: 'noreferrer',
                    title: t('cfg.updateTitle'),
                  }, t('cfg.updateAvailable', { version: updateVersion }))),
              h('div', { className: 'dsh-stabs-cfg__links' },
                infoLink(t('cfg.repo'), 'zhufei1000/dsh-titlebar-tabs', REPO_URL),
                infoLink(t('cfg.npm'), 'dsh-titlebar-tabs', NPM_URL),
                infoLink(t('cfg.pr'), t('cfg.prValue'), PULLS_URL))),
            h('div', { className: 'dsh-stabs-cfg__row' },
              h('span', { className: 'dsh-stabs-cfg__label' }, t('cfg.caption')),
              h('span', { className: 'dsh-stabs-cfg__hint' }, t('cfg.captionHint')),
              h('select', {
                className: 'dsh-stabs-cfg__select',
                value: config.caption,
                'aria-label': t('cfg.caption'),
                onChange: (event) => { setConfig({ caption: event.target.value }) },
              }, captionOptions)),
            colorRow('captionColor', config.captionColor, DEFAULT_CAPTION_COLOR),
            h('div', { className: 'dsh-stabs-cfg__row' },
              h('span', { className: 'dsh-stabs-cfg__label' }, t('cfg.fontSize')),
              h('span', { className: 'dsh-stabs-cfg__hint' }, t('cfg.fontSizeHint')),
              h('select', {
                className: 'dsh-stabs-cfg__select',
                value: String(config.fontSize),
                'data-config-key': 'fontSize',
                'aria-label': t('cfg.fontSize'),
                onChange: (event) => { setConfig({ fontSize: Number(event.target.value) }) },
              }, fontSizeOptions)),
            colorRow('activeColor', config.activeColor, DEFAULT_ACTIVE_COLOR),
            h('div', { className: 'dsh-stabs-cfg__row' },
              h('span', { className: 'dsh-stabs-cfg__label' }, t('cfg.visible')),
              h('span', { className: 'dsh-stabs-cfg__hint' }, t('cfg.visibleHint')),
              h('select', {
                className: 'dsh-stabs-cfg__select',
                value: String(config.visibleTabs),
                'aria-label': t('cfg.visible'),
                onChange: (event) => { setConfig({ visibleTabs: Number(event.target.value) }) },
              }, visibleOptions)),
            h('div', { className: 'dsh-stabs-cfg__row' },
              h('span', { className: 'dsh-stabs-cfg__label' }, t('cfg.done')),
              h('span', { className: 'dsh-stabs-cfg__hint' }, t('cfg.doneHint')),
              h('select', {
                className: 'dsh-stabs-cfg__select',
                value: String(config.doneLimit),
                'aria-label': t('cfg.done'),
                onChange: (event) => { setConfig({ doneLimit: Number(event.target.value) }) },
              }, doneOptions)),
            h('div', { className: 'dsh-stabs-cfg__row' },
              h('span', { className: 'dsh-stabs-cfg__label' }, t('cfg.history')),
              h('span', { className: 'dsh-stabs-cfg__hint' }, t('cfg.historyHint')),
              h('select', {
                className: 'dsh-stabs-cfg__select',
                value: String(config.historyDays),
                'aria-label': t('cfg.history'),
                onChange: (event) => { setConfig({ historyDays: Number(event.target.value) }) },
              }, historyOptions)),
            h('div', { className: 'dsh-stabs-cfg__row' },
              h('label', { className: 'dsh-stabs-cfg__inline' },
                h('input', {
                  className: 'dsh-stabs-cfg__check',
                  type: 'checkbox',
                  checked: config.followSidebar !== false,
                  onChange: (event) => { setConfig({ followSidebar: event.target.checked === true }) },
                }),
                h('span', { className: 'dsh-stabs-cfg__label' }, t('cfg.follow'))),
              h('span', { className: 'dsh-stabs-cfg__hint' }, t('cfg.followHint'))),
            h('div', { className: 'dsh-stabs-cfg__row' },
              h('label', { className: 'dsh-stabs-cfg__inline' },
                h('input', {
                  className: 'dsh-stabs-cfg__check',
                  type: 'checkbox',
                  checked: config.attentionFirst === true,
                  onChange: (event) => { setConfig({ attentionFirst: event.target.checked === true }) },
                }),
                h('span', { className: 'dsh-stabs-cfg__label' }, t('cfg.attention'))),
              h('span', { className: 'dsh-stabs-cfg__hint' }, t('cfg.attentionHint')))))
      }
      SettingsPanel.displayName = 'SessionTabsSettings'
      return SettingsPanel
    }
