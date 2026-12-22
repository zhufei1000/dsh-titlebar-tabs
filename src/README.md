# src/：client.js 的源片段

这些文件不是独立运行的 ES module，而是同一个
`window.__ModuleLoader__.load({ factory })` 作用域的片段。

- `00-header.txt` 是模块说明，构建时放在 wrapper 前面
- 不写 `import` / `export`
- 不写 `window.__ModuleLoader__`（外层 wrapper 由构建脚本生成）
- 按文件名编号顺序拼进 factory
- 共享 `React` / `h` / 前面片段声明的常量与函数

修改后运行：

```powershell
npm run build
npm run build:check
```

`client.js` 是生成物，仍需提交，因为 DSH 运行时只加载它。
