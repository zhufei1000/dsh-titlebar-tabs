# P3：`client.js` 单文件拆分方案

## 为什么需要构建

DSH 的客户端入口只加载一份 classic `<script>`，脚本执行时通过
`window.__ModuleLoader__.load({ id, factory })` 注册。它不会加载 `src/` 下的相对模块，
也不能在运行时依赖包外路径。

所以拆分目标不是「运行时多文件」，而是：

- **源码可拆分、可并行维护**
- **发布产物仍是单个 `client.js`**
- **构建可重复、可校验、无第三方依赖**

## 目录

```text
src/
  00-header.txt    原模块说明（仅注释，生成时放在文件顶部）
  00-runtime.js    React 之外的原生图元回退、spinner 相位
  10-constants.js  插件常量、配置键、URL、数量上下限
  20-strings.js    zh/en 文案与 translator
  30-model.js      纯逻辑：排序、行推导、历史、侧栏定位、tooltip
  40-store.js      store、localStorage、useSyncExternalStore、语言
  50-icons.js      状态图标、鲨鱼、箭头、关闭图标
  60-styles.js     STYLE_TEXT
  70-tabs.js       createTabsBar 与布局/焦点 Hooks
  80-settings.js   设置面板与徽章
  90-plugin.js     apply、订阅、插槽注册、诊断对象
scripts/
  build-client.mjs 拼接、写文件、--check
client.js          生成产物，提交到仓库并发布
```

`src/*.js` 是**工厂作用域片段**，不是独立 ES module，不写 `import` / `export`。
每个片段都保持 4 空格缩进，按编号顺序拼进 `factory`。

## 构建格式

```js
window.__ModuleLoader__.load({
  id: 'dsh-titlebar-tabs',
  factory: (require) => {
    const React = require('react')
    const h = React.createElement

    // src/00-runtime.js
    // src/10-constants.js
    // ...
    // src/90-plugin.js（以 return plugin 结束）
  },
})
```

构建脚本固定文件顺序；缺失、空文件、非法片段都直接失败。`--check` 只比较，不写文件。
脚本还会校验 `src/*.js` 集合与清单完全一致、片段不含 `import` / `export` / `__ModuleLoader__`、
header 只含注释，并用 `vm.Script` 解析生成物，提前拦截拼接语法错误。

## 任务分解

| 任务 | 负责范围 | 产物 |
|---|---|---|
| T1 模型层片段 | `00-runtime` ~ `40-store` | 纯逻辑与运行时文件 |
| T2 UI 层片段 | `50-icons` ~ `90-plugin` | UI、样式、接线文件 |
| T3 构建流水线 | `scripts/`、`package.json`、CI、文档 | 单文件生成与校验 |
| T4 独立复核 | 只读检查 | 边界、行为、测试报告 |

T1 / T2 只从冻结的 `client.js` 机械搬运，不修改行为；T3 不改业务逻辑；T4 不直接改代码。

## 验收门槛

1. `npm run build` 能生成 `client.js`
2. `npm run build:check` 通过（生成物与仓库文件一致）
3. `npm test`：25 / 25
4. `npm run test:ui`：键盘 + 布局重连 + 分页滑条 3 / 3（有 Chrome/Edge 时）
5. `npm pack --dry-run`：22 个文件（新增 `CHANGELOG.md` 和 `docs/SPLIT.md`），产物仍只有单个 `client.js`
6. 独立复核确认：
   - 源片段无 wrapper / 无 import/export
   - 生成物可被测试加载
   - 排序、键盘、焦点、布局重连、分页滑条、配置同步行为正确
   - 文档和 CI 与构建命令一致

## 回滚

`client.js` 是生成物，但仍是 git 跟踪文件。若拆分引入回归：

1. 恢复 `client.js` 到拆分前提交
2. 删除 `src/`、`scripts/` 和构建脚本改动
3. 保留测试/文档改动可单独评估

不涉及运行时数据迁移，回滚只需恢复文件。
