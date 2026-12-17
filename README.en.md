# dsh-titlebar-tabs

[![NPM Downloads](https://img.shields.io/npm/d18m/dsh-titlebar-tabs?logo=npm&logoColor=red&label=npm%20downloads)](https://www.npmjs.com/package/dsh-titlebar-tabs)
[![GitHub stars](https://img.shields.io/github/stars/zhufei1000/dsh-titlebar-tabs?style=social)](https://github.com/zhufei1000/dsh-titlebar-tabs)
[![dshfind](https://dshfind.com/api/badge/zhufei1000/dsh-titlebar-tabs)](https://dshfind.com/en/plugins/zhufei1000/dsh-titlebar-tabs?ref=badge)

[简体中文](https://github.com/zhufei1000/dsh-titlebar-tabs/blob/main/README.md) | **English**

Session tabs in the DeepSeek Harness titlebar. Five states read at a glance:

| State | Icon |
|---|---|
| Running | ![blue whale tail](https://cdn.jsdelivr.net/gh/zhufei1000/dsh-titlebar-tabs@main/assets/state-running.svg) **blue DeepSeek whale tail**, swishing side to side |
| Waiting for your choice (approval / plan review / question) | ![amber shark](https://cdn.jsdelivr.net/gh/zhufei1000/dsh-titlebar-tabs@main/assets/state-answer.svg) **amber shark** |
| Finished with an error | ![red shark](https://cdn.jsdelivr.net/gh/zhufei1000/dsh-titlebar-tabs@main/assets/state-failed.svg) **red shark** |
| Finished, unread | ![green shark](https://cdn.jsdelivr.net/gh/zhufei1000/dsh-titlebar-tabs@main/assets/state-unread.svg) **green shark** |
| Finished, read | ![default-colour shark](https://cdn.jsdelivr.net/gh/zhufei1000/dsh-titlebar-tabs@main/assets/state-read.svg) **default-colour shark** (white on dark themes) |

Order is **needs-you > running > failed > unread > read**. Running Sessions are ordered by start time,
newest first: the turn that started most recently sits furthest left.

- **Overflow with `>`**: hidden Sessions are pulled out one at a time; press again to collapse. The button
  only appears when something actually overflows.
- **`∨`** groups the hidden Sessions: "No room on the bar" (the ones that did not fit), the past N days
  (2 by default, 1–30) grouped by calendar day, and tabs closed during this launch, restorable with one click.
  Closed-tab records live only in memory: a reload or restart clears them from the closed group.
- **Click a tab** to jump to that Session and scroll the left sidebar to its row (expanding a collapsed
  workspace first). Turn this off in Settings if you prefer the sidebar to stay still.
- **Hover** shows the title, workspace and state. Each tab closes on its own with `×`; a closed Session
  returns when it starts another turn.
- **Selected tab**: when its title does not fit, the text scrolls continuously to the left and loops inside the tab (marquee).
  Other tabs keep the ellipsis. With reduced motion enabled it stays still and keeps the ellipsis.
- **Windows desktop**: the caption and the first tab align with the right edge of the left sidebar and follow
  it while the sidebar is dragged or collapsed.
- **Settings**: caption text; caption color (state green by default); font size (follows the app by default —
  the caption uses DSH's Font size setting, and Session tabs match the left sidebar's Session rows; pick a
  fixed 9–20 px to override both); selected tab outline color (whale-tail blue by default); visible tabs
  (1–12); finished Sessions listed (0–20); days kept in `∨` (1–30); sidebar scrolling; and "needs your
  choice" ahead of running.
- **Plugin info**: the top of the settings block shows npm downloads, GitHub Stars, and dshfind badges,
  plus links to the GitHub repository, NPM package, and pull requests. The "Issues and PRs welcome" link
  opens Issues. Badge counts load live and show `—` when unavailable; the links keep working. The same three
  dynamic badges also sit at the top of the README.

## Install

From npm:

```bash
dsh plugin --profile desktop add dsh-titlebar-tabs
```

From this repository:

```bash
dsh plugin --profile desktop add github:zhufei1000/dsh-titlebar-tabs
```

From a local checkout (development):

```text
plugin_manager install_bundle link:<absolute path to this directory>
```

Use `link:` rather than `file:`: `file:` copies the package, so later edits do not reach the profile;
`link:` symlinks it, and client HMR pushes edits to an open page within about 0.5 s.

## Files

| File | Purpose |
|---|---|
| `client.js` | browser half: row model, five state icons, titlebar, `>` expander, `∨` panel, Settings section, sidebar scrolling |
| `index.js` | Host half: empty implementation that holds the plugin row |
| `cordis.patch.yml` | bundle patch that inserts the `dsh-titlebar-tabs` row |
| `locale/*.json` | plugin-manager title, description and detail page (zh / en) |
| `icon.svg` | plugin icon |
| `docs/DETAIL.md` | behaviour details (also the plugin detail page) |
| `test/model.test.mjs` | pure-logic regression tests |
| `tools/harness/` | render fixture: real React + real `client.js`, headless screenshots and interaction checks (development only, not shipped) |

## Compatibility

`engines.dsh >= 0.3.0-rc.1`. Only public surfaces are used: `sessions.list`,
`uiSession.pendingInteractions`, `uiSession.sessionStatus`, `uiWorkspace.openSession`, the workspace
registry, `slots` registration and `plugins.bundle.config`, plus `@deepseek-ai/dsh-client-ui-primitives`'s
`FishLogo` (falls back to a state dot when unavailable). Missing services degrade individually; the Host half
has no routes and no background polling.

## License

[MIT](LICENSE)

Source: [github.com/zhufei1000/dsh-titlebar-tabs](https://github.com/zhufei1000/dsh-titlebar-tabs)
