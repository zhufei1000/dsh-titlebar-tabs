    // ── 样式 ──────────────────────────────────────────────────────────────────

    /** 组件的样式表；作为 React 元素渲染，卸载时随之消失。 */
    const STYLE_TEXT = `
.dsh-stabs{--dsh-stabs-caption:138px;--dsh-stabs-divider-color:color-mix(in srgb,var(--dsw-alias-label-secondary) 42%,var(--dsw-alias-border-l2));box-sizing:border-box;color:var(--dsw-alias-label-primary);font:inherit;line-height:1;-webkit-app-region:no-drag}
/* 包裹层：只用来判断「点在标签条/面板里还是外面」，不参与布局。 */
.dsh-stabs__root{display:contents}
.dsh-stabs *{box-sizing:border-box}
.dsh-stabs__row{display:flex;align-items:center;gap:4px;min-width:0;width:100%}
/* 标签区**按内容宽度**排，不抢占剩余空间：这样 <、> 与 ∨ 紧跟在标签后面，
   而不是被推到标题栏最右端。放不下时整块一起收缩（标签自己省略号），分页按钮不会被挤出去。 */
.dsh-stabs__tabs{display:flex;align-items:center;gap:4px;flex:0 1 auto;min-width:0;overflow:hidden}
/* 已完成且已读的分组边界：中性短胶囊，比 1px hairline 更容易看见，又不用状态色抢图标。
   颜色由 label-secondary 与 border-l2 混合，深浅主题都保持柔和但清晰的对比。 */
.dsh-stabs__divider{flex:none;align-self:center;width:2px;height:14px;margin:0 3px;border-radius:999px;background:var(--dsh-stabs-divider-color)}
/* 开头的标题：默认跟随主题的次级文字色（不再默认状态绿），保持轻量的分组标签感。
   字号从 DSH 的「字号大小」自动缩放到紧凑区间（11–14px），比会话标签小半档；固定字号时同样缩放。
   后面只留一条很淡的中性短线作为侧栏边界提示，不跟着自定义标题色变色。 */
.dsh-stabs__caption{flex:none;display:inline-flex;align-items:center;gap:6px;height:calc(1em + 8px);padding-right:4px;color:var(--dsw-alias-label-secondary);font-size:clamp(11px,calc(var(--dsh-stabs-caption-font-size,var(--dsh-content-font-size,14px)) * .82),14px);font-weight:600;letter-spacing:.04em;white-space:nowrap;user-select:none}
.dsh-stabs[data-caption-custom="1"] .dsh-stabs__caption{color:var(--dsh-stabs-caption-color,#8b95a5)}
.dsh-stabs__captionText{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-stabs__caption::after{content:'';flex:none;width:2px;height:10px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-secondary) 30%,var(--dsw-alias-border-l2))}
/* 与左侧栏对齐：标题框从菜单锚点撑到侧栏右边界，文字靠右；负 margin 抵掉 row 的 gap，
   让首个标签的左缘正好落在侧栏那条竖线上（标题末尾的淡细线也落在同一条线上）。 */
.dsh-stabs[data-align="sidebar"] .dsh-stabs__caption{width:var(--dsh-stabs-caption-w);justify-content:flex-end;padding-right:0;margin-right:-4px;overflow:hidden}
.dsh-stabs__caption--empty::after{display:none}
.dsh-stabs--chrome{position:fixed;top:0;height:var(--dsh-windows-titlebar-height,40px);left:calc(var(--dsh-windows-menu-start,48px) + 108px);right:calc(var(--dsh-stabs-caption,138px) + 8px);z-index:1090;display:flex;align-items:center;pointer-events:auto;-webkit-app-region:drag}
.dsh-stabs--header{display:inline-flex;align-items:center;min-width:0;max-width:100%}
html:not([data-windows-titlebar]) .dsh-stabs--chrome{display:none}
html[data-windows-titlebar] .dsh-stabs--header{display:none}
/* 只有 Windows 标题栏变体可拖动；标签、分页按钮和菜单设 no-drag，空白区域、标题文字和分隔线保留 drag。 */
.dsh-stabs--chrome .dsh-stabs__row,.dsh-stabs--chrome .dsh-stabs__caption,.dsh-stabs--chrome .dsh-stabs__tabs{-webkit-app-region:drag}
.dsh-stabs__tab,.dsh-stabs__tab *,.dsh-stabs__prev,.dsh-stabs__prev *,.dsh-stabs__more,.dsh-stabs__more *,.dsh-stabs__history,.dsh-stabs__history *,.dsh-stabs__menu,.dsh-stabs__menu *{-webkit-app-region:no-drag}
/* 会话标签文字：默认与左侧栏会话行同字体（14px / 20px / 400，字体族跟随应用）；插件里选了固定字号时
   由 --dsh-stabs-tab-font-size 覆盖，所有标签、> / ∨ / × 按钮与 ∨ 面板一起缩放。 */
.dsh-stabs__tab{position:relative;--dsh-stabs-tab-max:220px;flex:0 1 auto;min-width:44px;max-width:var(--dsh-stabs-tab-max);display:inline-flex;align-items:center;height:calc(1em + 10px);padding:0 2px 0 0;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-specific-sidebar-fill);color:var(--dsw-alias-label-primary);font:inherit;font-size:var(--dsh-stabs-tab-font-size,14px);line-height:1;cursor:pointer;overflow:hidden;transition:background .12s ease,border-color .12s ease,box-shadow .12s ease}
/* 可聚焦的是内层按钮；外层只负责标签的胶囊外形、状态边框和关闭按钮。 */
.dsh-stabs__tabMain{display:inline-flex;align-items:center;gap:6px;flex:1 1 auto;min-width:0;height:100%;padding:0 2px 0 8px;border:0;background:transparent;color:inherit;font:inherit;font-size:var(--dsh-stabs-tab-font-size,14px);line-height:1;text-align:left;cursor:pointer}
.dsh-stabs__tabMain:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#3b82f6);outline-offset:-2px;border-radius:6px}
/* 进行中的标签统一按最大宽度排版：中英文标题长短不同时，不会让同一行运行中标签忽宽忽窄。 */
.dsh-stabs__tab[data-state="running"]{flex-basis:var(--dsh-stabs-tab-max);width:var(--dsh-stabs-tab-max)}
/* 置顶：悬停/键盘聚焦时状态图标让位给图钉按钮；已置顶标签在静止时保留一个小图钉。 */
.dsh-stabs__pinToggle{position:absolute;left:8px;top:50%;transform:translateY(-50%);z-index:2;display:inline-flex;align-items:center;justify-content:center;width:1.1em;height:1.1em;min-width:16px;min-height:16px;padding:0;border:0;border-radius:5px;background:transparent;color:var(--dsh-stabs-divider-color);font:inherit;font-size:var(--dsh-stabs-tab-font-size,14px);line-height:1;cursor:pointer;opacity:0;visibility:hidden;pointer-events:none;transition:opacity .12s ease,background .12s ease,color .12s ease}
.dsh-stabs__tab:hover .dsh-stabs__pinToggle,.dsh-stabs__tab:focus-within .dsh-stabs__pinToggle{opacity:1;visibility:visible;pointer-events:auto}
.dsh-stabs__pinToggle:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent)}
.dsh-stabs__pinToggle .dsh-stabs__glyph{width:.9em;height:.9em}
.dsh-stabs__tab:hover .dsh-stabs__tabMain > .dsh-stabs__tailWag,.dsh-stabs__tab:hover .dsh-stabs__tabMain > .dsh-stabs__fish,.dsh-stabs__tab:hover .dsh-stabs__tabMain > .dsh-stabs__dot,.dsh-stabs__tab:focus-within .dsh-stabs__tabMain > .dsh-stabs__tailWag,.dsh-stabs__tab:focus-within .dsh-stabs__tabMain > .dsh-stabs__fish,.dsh-stabs__tab:focus-within .dsh-stabs__tabMain > .dsh-stabs__dot{visibility:hidden;opacity:0}
.dsh-stabs__pinnedMark{flex:none;display:inline-flex;align-items:center;justify-content:center;width:1em;height:1em;color:var(--dsh-stabs-divider-color);opacity:.9;transition:opacity .12s ease}
.dsh-stabs__pinnedMark .dsh-stabs__glyph{width:.8em;height:.8em}
.dsh-stabs__tab:hover .dsh-stabs__pinnedMark,.dsh-stabs__tab:focus-within .dsh-stabs__pinnedMark{opacity:0;visibility:hidden}
.dsh-stabs__pinnedDivider{flex:none;display:inline-flex;align-items:center;gap:3px;align-self:center;margin:0 1px 0 2px;color:var(--dsh-stabs-divider-color)}
.dsh-stabs__pinnedDivider .dsh-stabs__glyph{width:16px;height:16px;opacity:1}
.dsh-stabs__pinnedDividerLine{width:2px;height:16px;border-radius:999px;background:var(--dsh-stabs-divider-color)}
.dsh-stabs--chrome .dsh-stabs__tab{height:calc(1em + 10px);--dsh-stabs-tab-max:190px}
/* 已读页只做轻微滑入 + 淡入，不改变宽度，避免分页时整条布局抖动。 */
.dsh-stabs__tabs[data-page-dir="next"] .dsh-stabs__tab[data-read="1"]{animation:dsh-stabs-tab-in-next .26s cubic-bezier(.22,.8,.3,1) both}
.dsh-stabs__tabs[data-page-dir="prev"] .dsh-stabs__tab[data-read="1"]{animation:dsh-stabs-tab-in-prev .26s cubic-bezier(.22,.8,.3,1) both}
@keyframes dsh-stabs-tab-in-next{from{opacity:0;transform:translateX(12px)}to{opacity:1;transform:none}}
@keyframes dsh-stabs-tab-in-prev{from{opacity:0;transform:translateX(-12px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){.dsh-stabs__tab[data-read="1"]{animation:none}}
.dsh-stabs__tab:hover{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2)}
/* 选中的会话条：外框与光圈用设置里的颜色（默认鲸尾蓝），优先于「等待选择」的状态边框。 */
.dsh-stabs__tab[data-active="true"]{border-color:var(--dsh-stabs-active-color,#4176e6);background:var(--dsw-alias-bg-layer-2);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsh-stabs-active-color,#4176e6) 35%,transparent)}
.dsh-stabs__tab[data-state="answer"]:not([data-active="true"]){border-color:var(--dsw-alias-state-warn-primary)}
/* 标题默认省略号截断；只有选中的标签、且文字确实显示不全时才走马灯（data-marquee=1）。
   走马灯是持续向左滚：内层文字保持全文宽度，并在它右边绝对定位一份同样的文字；
   第一份滚出左边时，第二份正好接上，循环没有空白，也不左右回摆。
   减弱动效偏好由 JS 判断，那种情况下不启用 data-marquee，仍是普通省略号。 */
.dsh-stabs__label{min-width:0;overflow:hidden;white-space:nowrap;font-weight:400;line-height:1.428571}
.dsh-stabs__labelText{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:inherit}
.dsh-stabs__label[data-marquee="1"] .dsh-stabs__labelText{display:inline-block;position:relative;width:max-content;max-width:none;overflow:visible;text-overflow:clip;animation:dsh-stabs-marquee var(--dsh-stabs-marquee-duration,8000ms) linear infinite;will-change:transform}
.dsh-stabs__labelGhost{position:absolute;top:0;left:calc(100% + 40px);white-space:nowrap;pointer-events:none}
@keyframes dsh-stabs-marquee{from{transform:translateX(0)}to{transform:translateX(calc(-100% - 40px))}}
.dsh-stabs__close{position:relative;flex:none;display:inline-flex;align-items:center;justify-content:center;width:1.15em;height:1.15em;min-width:16px;min-height:16px;margin-right:2px;padding:0;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:var(--dsh-stabs-tab-font-size,14px);line-height:1;cursor:pointer;opacity:.55;transition:opacity .12s ease,background .12s ease,color .12s ease}
/* 图标本身保持紧凑，透明命中区扩到约 24px，鼠标/触摸都更好点。 */
.dsh-stabs__close::after{content:'';position:absolute;inset:-4px;border-radius:8px}
.dsh-stabs__tab:hover .dsh-stabs__close,.dsh-stabs__tab:focus-within .dsh-stabs__close{opacity:.9}
.dsh-stabs__close:hover{opacity:1;background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);color:var(--dsw-alias-label-primary)}
.dsh-stabs__close:focus-visible,.dsh-stabs__pinToggle:focus-visible,.dsh-stabs__prev:focus-visible,.dsh-stabs__more:focus-visible,.dsh-stabs__history:focus-visible,.dsh-stabs__menuRow:focus-visible,.dsh-stabs__menuRestore:focus-visible,.dsh-stabs-cfg__select:focus-visible,.dsh-stabs-cfg__color:focus-visible,.dsh-stabs-cfg__check:focus-visible,.dsh-stabs-cfg__reset:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#3b82f6);outline-offset:1px}
.dsh-stabs__prev,.dsh-stabs__more{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:3px;height:calc(1em + 10px);min-width:22px;padding:0 4px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-specific-sidebar-fill);color:var(--dsw-alias-label-secondary);font:inherit;font-size:var(--dsh-stabs-tab-font-size,14px);line-height:1;cursor:pointer;transition:background .12s ease,color .12s ease,border-color .12s ease}
.dsh-stabs__prev:hover,.dsh-stabs__more:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
/* ∨：过去的会话。比 > 更安静，常驻。 */
.dsh-stabs__history{flex:none;display:inline-flex;align-items:center;justify-content:center;width:calc(1em + 6px);height:calc(1em + 10px);min-width:20px;padding:0;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:var(--dsh-stabs-tab-font-size,14px);line-height:1;cursor:pointer;transition:background .12s ease,color .12s ease,border-color .12s ease}
.dsh-stabs__history:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.dsh-stabs__history[aria-expanded="true"]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l1)}
.dsh-stabs__history .dsh-stabs__glyph{transition:transform .2s ease}
.dsh-stabs__history[aria-expanded="true"] .dsh-stabs__glyph{transform:rotate(180deg)}
.dsh-stabs__glyph{display:block;flex:none;width:1em;height:1em}
.dsh-stabs__close .dsh-stabs__glyph{width:.85em;height:.85em}
/* DS 鲨鱼：状态黄＝等待选择，状态绿＝未读，状态红＝出错，默认色（深色主题即白色）＝已读；同一份原生图形，只换颜色。 */
.dsh-stabs__fish{flex:none;display:inline-flex;align-items:center;color:var(--dsw-alias-label-primary);opacity:.82}
.dsh-stabs__fish--answer{color:var(--dsw-alias-state-warn-primary);opacity:1}
.dsh-stabs__fish--unread{color:var(--dsw-alias-state-success-primary);opacity:1}
.dsh-stabs__fish--failed{color:var(--dsw-alias-state-error-primary);opacity:1}
.dsh-stabs__fish svg{display:block;width:1.1em;height:1.1em}
/* 进行中的蓝鲸尾：绕尾巴根部左右摆（左下那截几乎定点），像在游。 */
/* 颜色用 --dsw-alias-state-business-primary（= deepseek-500 那种蓝）：
   --dsw-alias-brand-primary 在官方主题里是中性墨色/近白，拿来当「蓝」会得到一条白尾巴。 */
.dsh-stabs__tailWag{flex:none;display:grid;place-items:center;width:1.1em;height:1.1em;color:var(--dsw-alias-state-business-primary,#4176e6);transform-origin:38% 66%;animation:dsh-stabs-tail-wag .78s ease-in-out infinite alternate;animation-delay:var(--dsh-stabs-phase,0ms);will-change:transform}
.dsh-stabs__tail{display:block;width:100%;height:100%}
@keyframes dsh-stabs-tail-wag{from{transform:rotate(-13deg)}to{transform:rotate(13deg)}}
/* 进行中标签底部：背景保持透明，只让一段蓝色渐变高光沿水平方向循环流动；
   高光扫过时才有蓝线，静止时不留下常驻的底线。用独立宽度的伪元素做 transform 动画，
   保证整段高光大部分时间都在标签内，只在首尾短暂消失。只动 transform，不改变布局。 */
.dsh-stabs__tab[data-state="running"]::after{content:'';position:absolute;left:4px;bottom:1px;width:40%;height:2px;border-radius:999px;pointer-events:none;background:linear-gradient(90deg,transparent 0%,color-mix(in srgb,var(--dsw-alias-state-business-primary,#4176e6) 32%,transparent) 18%,var(--dsw-alias-state-business-primary,#4176e6) 50%,color-mix(in srgb,var(--dsw-alias-state-business-primary,#4176e6) 32%,transparent) 82%,transparent 100%);animation:dsh-stabs-run-line 1.9s linear infinite;animation-delay:var(--dsh-stabs-phase,0ms);transform:translateX(-110%);will-change:transform}
@keyframes dsh-stabs-run-line{from{transform:translateX(-110%)}to{transform:translateX(250%)}}
/* 减少动态效果时没有流动可看：保留一条静态淡蓝线，避免这个状态提示完全消失。 */
@media (prefers-reduced-motion: reduce){.dsh-stabs__tailWag{animation:none}.dsh-stabs__tab[data-state="running"]::after{width:auto;right:4px;animation:none;transform:none;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4176e6) 34%,transparent)}}
.dsh-stabs__dot{position:relative;display:inline-block;flex:none;width:.75em;height:.75em;color:var(--dsw-alias-state-success-primary)}
/* 光环 + 芯部：一层同色低透明度的柔光，一道内侧高光，深浅色下都有体积感。 */
.dsh-stabs__dot::before{content:'';position:absolute;inset:-1px;border-radius:50%;background:currentColor;opacity:.16}
.dsh-stabs__dotCore{position:absolute;inset:20%;border-radius:50%;background:currentColor;box-shadow:inset 0 .5px .5px rgba(255,255,255,.45),inset 0 -.5px .5px rgba(0,0,0,.12)}
.dsh-stabs__dot[data-state="answer"]{color:var(--dsw-alias-state-warn-primary)}
.dsh-stabs__dot[data-state="failed"]{color:var(--dsw-alias-state-error-primary)}
.dsh-stabs__dot[data-state="read"]{color:var(--dsw-alias-label-primary)}
.dsh-stabs__menu{position:fixed;z-index:1200;min-width:210px;max-width:min(330px,calc(100vw - 24px));max-height:min(60vh,420px);overflow:auto;padding:6px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-overlay);box-shadow:0 12px 32px rgba(0,0,0,.28);font:inherit;font-size:var(--dsh-stabs-tab-font-size,14px);line-height:1.3;-webkit-app-region:no-drag;animation:dsh-stabs-menu-in-left .18s ease-out both}
/* 从按钮那一侧「长出来」：左对齐（往右展开）时原点在左上，右对齐时在右上。 */
.dsh-stabs__menu[data-anchor="left"]{transform-origin:top left;animation-name:dsh-stabs-menu-in-left}
.dsh-stabs__menu[data-anchor="right"]{transform-origin:top right;animation-name:dsh-stabs-menu-in-right}
@keyframes dsh-stabs-menu-in-left{from{opacity:0;transform:translate(-6px,-3px) scale(.985)}to{opacity:1;transform:none}}
@keyframes dsh-stabs-menu-in-right{from{opacity:0;transform:translate(6px,-3px) scale(.985)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){.dsh-stabs__menu{animation:none}}
.dsh-stabs__menuGroup{padding:6px 6px 2px;color:var(--dsw-alias-label-secondary);font-size:.78em;letter-spacing:.04em}
.dsh-stabs__menuRow{display:flex;align-items:center;gap:6px;width:100%;padding:5px 6px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:1em;line-height:1.3;text-align:left;cursor:pointer}
.dsh-stabs__menuRow:hover{background:var(--dsw-alias-bg-layer-2)}
.dsh-stabs__menuLabel{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-stabs__menuWorkspace{flex:none;margin-left:auto;color:var(--dsw-alias-label-secondary);font-size:.78em;white-space:nowrap;max-width:40%;overflow:hidden;text-overflow:ellipsis}
.dsh-stabs__menuRestore{flex:none;margin-left:auto;padding:1px 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:5px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:.78em;cursor:pointer}
.dsh-stabs__menuRestore:hover{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l2)}
.dsh-stabs__menuSep{height:1px;margin:4px 2px;background:var(--dsw-alias-border-l1)}
.dsh-stabs__menuEmpty{padding:6px;color:var(--dsw-alias-label-secondary);font-size:.85em}
.dsh-stabs-cfg{display:flex;flex-direction:column;gap:10px;margin:8px 0 4px;font:inherit}
.dsh-stabs-cfg__title{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:600;letter-spacing:.02em}
.dsh-stabs-cfg__about{display:flex;flex-direction:column;gap:5px;padding:9px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1)}
.dsh-stabs-cfg__aboutHead{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.dsh-stabs-cfg__aboutTitle{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary)}
.dsh-stabs-cfg__aboutHint{font-size:11px;line-height:1.4;color:var(--dsw-alias-label-secondary);text-decoration:none}
.dsh-stabs-cfg__aboutHint:hover{color:var(--dsw-alias-label-primary);text-decoration:underline}
.dsh-stabs-cfg__versionRow{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:1px 0 2px}
.dsh-stabs-cfg__version{font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.dsh-stabs-cfg__update{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-brand-primary,#3b82f6) 14%,transparent);color:var(--dsw-alias-brand-primary,#3b82f6);font-size:11px;line-height:1.6;font-weight:600;text-decoration:none}
.dsh-stabs-cfg__update:hover{text-decoration:underline}
.dsh-stabs-cfg__badges{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:1px 0 2px}
.dsh-stabs-cfg__badge{position:relative;display:inline-flex;align-items:stretch;height:20px;border-radius:3px;overflow:hidden;text-decoration:none !important;font:500 11px/20px Verdana,Geneva,'DejaVu Sans',sans-serif;letter-spacing:.01em;white-space:nowrap;box-shadow:0 0 0 1px rgba(0,0,0,.12);transition:filter .12s ease}
.dsh-stabs-cfg__badge::after{content:'';position:absolute;inset:0;background:linear-gradient(to bottom,rgba(255,255,255,.12),rgba(0,0,0,.12));pointer-events:none}
.dsh-stabs-cfg__badge:hover{filter:brightness(1.08);text-decoration:none}
.dsh-stabs-cfg__badgeSide{display:inline-flex;align-items:center;gap:4px;padding:0 6px 0 5px}
.dsh-stabs-cfg__badgeSide--value{padding:0 6px;font-weight:700}
.dsh-stabs-cfg__badgeIcon{display:inline-flex;align-items:center;justify-content:center;width:12px;height:12px;flex:none}
.dsh-stabs-cfg__badgeIcon svg{display:block;width:12px;height:12px}
.dsh-stabs-cfg__badge--npm .dsh-stabs-cfg__badgeSide:first-child{background:#555;color:#fff}
.dsh-stabs-cfg__badge--npm .dsh-stabs-cfg__badgeSide--value{background:#4b0;color:#fff}
.dsh-stabs-cfg__badge--stars{background:#fcfcfc;color:#333;box-shadow:0 0 0 1px #d5d5d5}
.dsh-stabs-cfg__badge--stars .dsh-stabs-cfg__badgeSide:first-child{background:#fcfcfc}
.dsh-stabs-cfg__badge--stars .dsh-stabs-cfg__badgeSide--value{background:#fafafa;color:#333;box-shadow:inset 1px 0 0 rgba(0,0,0,.06)}
.dsh-stabs-cfg__badge--dshfind .dsh-stabs-cfg__badgeSide:first-child{background:#3f3f46;color:#fff}
.dsh-stabs-cfg__badge--dshfind .dsh-stabs-cfg__badgeSide--value{background:#4f6ef7;color:#fff}
.dsh-stabs-cfg__links{display:flex;flex-direction:column}
.dsh-stabs-cfg__link{display:flex;align-items:baseline;gap:7px;padding:4px 0;color:inherit;text-decoration:none}
.dsh-stabs-cfg__link + .dsh-stabs-cfg__link{border-top:1px solid color-mix(in srgb,var(--dsw-alias-border-l1) 65%,transparent)}
.dsh-stabs-cfg__linkLabel{flex:0 0 auto;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.5}
.dsh-stabs-cfg__linkValue{flex:1 1 auto;min-width:0;color:var(--dsw-alias-label-primary);font-size:11px;line-height:1.5;overflow-wrap:anywhere}
.dsh-stabs-cfg__link:hover .dsh-stabs-cfg__linkValue{text-decoration:underline;color:var(--dsw-alias-brand-primary)}
.dsh-stabs-cfg__linkArrow{flex:none;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.5}
.dsh-stabs-cfg__row{display:flex;flex-direction:column;gap:3px}
.dsh-stabs-cfg__inline{display:flex;align-items:center;gap:8px}
.dsh-stabs-cfg__label{font-size:13px;line-height:1.4;color:var(--dsw-alias-label-primary)}
.dsh-stabs-cfg__hint{font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.dsh-stabs-cfg__select{align-self:flex-start;min-width:88px;margin-top:2px;padding:3px 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer}
.dsh-stabs-cfg__check{flex:none;width:14px;height:14px;margin:0;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}
.dsh-stabs-cfg__colorRow{display:flex;align-items:center;gap:8px;align-self:flex-start;margin-top:2px}
.dsh-stabs-cfg__color{width:38px;height:26px;padding:0;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-layer-1);cursor:pointer}
.dsh-stabs-cfg__color::-webkit-color-swatch-wrapper{padding:2px}
.dsh-stabs-cfg__color::-webkit-color-swatch{border:0;border-radius:4px}
.dsh-stabs-cfg__hex{font-family:ui-monospace,Consolas,'SF Mono',monospace;font-size:12px;color:var(--dsw-alias-label-secondary);min-width:62px}
.dsh-stabs-cfg__reset{padding:2px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:1.4;cursor:pointer}
.dsh-stabs-cfg__reset:hover:not(:disabled){color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l2)}
.dsh-stabs-cfg__reset:disabled{opacity:.45;cursor:default}
/* Windows 强制颜色 / 高对比度下，状态色可能被系统覆盖；至少把焦点和选中边界画清楚。 */
@media (forced-colors: active){
  .dsh-stabs__tab,.dsh-stabs__prev,.dsh-stabs__more,.dsh-stabs__history,.dsh-stabs__menu,.dsh-stabs-cfg__select,.dsh-stabs-cfg__color,.dsh-stabs-cfg__reset{border-color:CanvasText}
  .dsh-stabs__divider{background:CanvasText}
  .dsh-stabs__pinnedDividerLine{background:CanvasText}
  .dsh-stabs__pinToggle,.dsh-stabs__pinnedMark,.dsh-stabs__pinnedDivider{color:CanvasText}
  .dsh-stabs__caption::after{background:CanvasText}
  .dsh-stabs__tab[data-active="true"]{border-color:Highlight;box-shadow:none}
  .dsh-stabs__history[aria-expanded="true"]{border-color:Highlight}
  .dsh-stabs__tabMain:focus-visible,.dsh-stabs__close:focus-visible,.dsh-stabs__pinToggle:focus-visible,.dsh-stabs__prev:focus-visible,.dsh-stabs__more:focus-visible,.dsh-stabs__history:focus-visible,.dsh-stabs__menuRow:focus-visible,.dsh-stabs__menuRestore:focus-visible,.dsh-stabs-cfg__select:focus-visible,.dsh-stabs-cfg__color:focus-visible,.dsh-stabs-cfg__check:focus-visible,.dsh-stabs-cfg__reset:focus-visible{outline-color:Highlight}
}
`

    /**
     * 整份样式只挂到 document.head 一次：标签条两个变体 + 设置面板共用同一份，
     * 避免每个组件各渲染一份约 20KB 的 `<style>`，重复解析并占用多份 CSSOM。
     * 固定 id 让 HMR / 重新启用插件时复用并更新已有节点；插件卸载后节点留着无害。
     */
    const STYLE_ELEMENT_ID = 'dsh-titlebar-tabs-style'
    function ensureStyleElement() {
      let node = null
      try {
        if (typeof document === 'undefined' || !document.head) return () => {}
        node = typeof document.getElementById === 'function'
          ? document.getElementById(STYLE_ELEMENT_ID)
          : null
        if (node === null || node === undefined) {
          if (typeof document.createElement !== 'function') return () => {}
          node = document.createElement('style')
          node.id = STYLE_ELEMENT_ID
          node.setAttribute('data-dsh-titlebar-tabs', '')
          document.head.appendChild(node)
        }
        if (node.textContent !== STYLE_TEXT) node.textContent = STYLE_TEXT
        return () => {
          try {
            if (node !== null && node.parentNode) node.parentNode.removeChild(node)
          } catch {
            /* 忽略：卸载清理不应影响宿主 */
          }
        }
      } catch {
        /* 忽略：样式注入失败时宿主仍会渲染，只是没有插件自己的样式 */
        return () => {}
      }
    }
