# 发布清单

这个插件只发布到自己的账号下，三个渠道：

1. npm：`dsh-titlebar-tabs`
2. GitHub：`github.com/zhufei1000/dsh-titlebar-tabs`
3. 仓库里的自建插件索引：`catalog/index.json`

## 1. 本地自检

```powershell
npm run build
npm run build:check
npm test
npm run test:ui   # 需要本机 Chrome / Edge
node --check client.js
node --check tools/harness/harness.js
```

渲染夹具（可选，但改 UI 时建议跑）：

```powershell
node tools/harness/serve.mjs 7819
# 打开 http://127.0.0.1:7819/tools/harness/index.html?scene=appearance&caption=status
# 再看 ...?scene=appearance-interact 和 ...?scene=interact
```

## 2. 版本号

**只在正式发布时递增**；本地修复、调试构建保持当前版本号不变。要改两处：

- `package.json` 的 `version`
- `src/90-plugin.js` 里 `__DSH_SESSION_TABS__.version`（两处），然后 `npm run build`

## 3. GitHub

```powershell
git add -A
git commit -m "release: dsh-titlebar-tabs X.Y.Z"
git push
git tag -a vX.Y.Z -m "dsh-titlebar-tabs X.Y.Z"
git push origin vX.Y.Z
gh release create vX.Y.Z --title "dsh-titlebar-tabs X.Y.Z" --notes "<变更摘要>"
```

`README.md`、`README.en.md`、`docs/DETAIL.md`、`catalog/index.json` 一起随版本更新。

## 4. npm

本机默认 registry 是 npmmirror，发布时必须指到 npmjs：

```powershell
$env:npm_config_registry = 'https://registry.npmjs.org'
npm publish --access public
```

发布后 npm 可能先处理几分钟。验证要按产物，不要只看命令输出：

```powershell
npm view dsh-titlebar-tabs@X.Y.Z version --registry=https://registry.npmjs.org
# 下载 tarball 后与工作区逐文件比对
```

## 5. 自建插件索引

插件市场靠 `catalog/index.json` 发现版本。每次正式发布同步两项：

- `version`：新版本号
- `publishTimestamp`：npm 发布时间的 Unix 秒

推送后地址是：

```text
https://cdn.jsdelivr.net/gh/zhufei1000/dsh-titlebar-tabs@main/catalog/index.json
```

可以用官方解析器本地校验格式；解析失败会直接抛错。

## 6. 本地安装

发布后把桌面 profile 切到新版本：

```text
plugin_manager remove_bundle target=dsh-titlebar-tabs
plugin_manager install_bundle target=dsh-titlebar-tabs@X.Y.Z registry=https://registry.npmjs.org
```

或从 GitHub 源安装：

```text
plugin_manager install_bundle target=github:zhufei1000/dsh-titlebar-tabs
```

装完刷新界面（`Ctrl+R`）。
