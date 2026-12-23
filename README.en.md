# dsh-titlebar-tabs

[![NPM Downloads](https://img.shields.io/npm/d18m/dsh-titlebar-tabs?logo=npm&logoColor=red&label=npm%20downloads)](https://www.npmjs.com/package/dsh-titlebar-tabs)
[![GitHub stars](https://img.shields.io/github/stars/zhufei1000/dsh-titlebar-tabs?style=social)](https://github.com/zhufei1000/dsh-titlebar-tabs)
[![dshfind](https://dshfind.com/api/badge/zhufei1000/dsh-titlebar-tabs)](https://dshfind.com/en/plugins/zhufei1000/dsh-titlebar-tabs?ref=badge)

[简体中文](https://github.com/zhufei1000/dsh-titlebar-tabs/blob/main/README.md) | **English**

Session tabs in the DeepSeek Harness titlebar. Five states read at a glance:

| State | Icon |
|---|---|
| Running | ![blue whale tail](https://cdn.jsdelivr.net/gh/zhufei1000/dsh-titlebar-tabs@main/assets/state-running.svg) **blue DeepSeek whale tail**, swishing side to side, with a flowing blue line along the bottom of the tab |
| Waiting for your choice (approval / plan review / question) | ![amber shark](https://cdn.jsdelivr.net/gh/zhufei1000/dsh-titlebar-tabs@main/assets/state-answer.svg) **amber shark** |
| Finished with an error | ![red shark](https://cdn.jsdelivr.net/gh/zhufei1000/dsh-titlebar-tabs@main/assets/state-failed.svg) **red shark** |
| Finished, unread | ![green shark](https://cdn.jsdelivr.net/gh/zhufei1000/dsh-titlebar-tabs@main/assets/state-unread.svg) **green shark** |
| Finished, read | ![default-colour shark](https://cdn.jsdelivr.net/gh/zhufei1000/dsh-titlebar-tabs@main/assets/state-read.svg) **default-colour shark** (white on dark themes) |

Order is **needs-you > running > failed > unread > read**. Running Sessions are ordered by start time,
newest first: the turn that started most recently sits furthest left.

![Five session tabs in the DSH titlebar with status colours and overflow controls](docs/preview.svg)

- **Overflow with `<` / `>`**: running, waiting, failed and unread Sessions always stay on the bar and keep
  their width; each press moves only the completed-and-read group by one Session. These are pager buttons, not an expander;
  the arrow disappears at the first / last page. A neutral short capsule marks that group; the caption uses the theme's secondary label colour.
- **`∨`** groups the hidden Sessions: the ones outside the current page, the past N days
  (2 by default, 1–30) grouped by calendar day, and tabs closed during this launch, restorable with one click.
  Closed-tab records live only in memory: a reload or restart clears them from the closed group.
- **Click a tab** to jump to that Session and scroll the left sidebar to its row (expanding a collapsed
  workspace first). Turn this off in Settings if you prefer the sidebar to stay still.
- **Hover** shows the title, workspace and state. Each tab closes on its own with `×`; a closed Session
  returns when it starts another turn.
- **Keyboard support**: arrow keys move focus between tabs, `Home` / `End` jump to either edge, `Enter` /
  Space opens the focused tab, `Delete` closes it, and `Esc` closes a panel and returns focus to its trigger.
  Focus is always visible.
- **Late or replaced shells**: if the titlebar menu or layout frame mounts late or is replaced, the plugin
  re-measures instead of keeping a stale anchor.
- **Multi-window sync**: settings changed in another DSH window arrive through the `storage` event.
- **Selected tab**: when its title does not fit, the text scrolls continuously to the left and loops inside the tab (marquee).
  Other tabs keep the ellipsis. With reduced motion enabled it stays still and keeps the ellipsis.
- **Windows desktop**: the caption and the first tab align with the right edge of the left sidebar and follow
  it while the sidebar is dragged or collapsed.
- **Settings**: caption text; caption text color (theme secondary by default); font size (follows the app by default —
  the caption scales compactly from DSH's Font size setting, and Session tabs match the left sidebar's Session rows; pick a
  fixed 9–20 px to override both); selected tab outline color (whale-tail blue by default); tab budget
  (1–12; priority states are always kept); finished Sessions listed (0–20); days kept in `∨` (1–30); sidebar scrolling; and "needs your
  choice" ahead of running.
- **Plugin info**: the top of the settings block shows npm downloads, GitHub Stars, and dshfind badges,
  plus links to the GitHub repository, NPM package, and pull requests. The "Issues and PRs welcome" link
  opens Issues. Badge counts load on demand (cached for 10 minutes) and show `—` when unavailable; the links
  keep working. The same three dynamic badges also sit at the top of the README.

Opening the plugin detail page reads public counts from `api.npmjs.org` and `api.github.com`; no Session
content is sent, the counts are cached for 10 minutes, and failures back off for 30 seconds.

## What's new in 0.5.2

- **Running state**: keep the blue whale tail swishing and add a transparent-base flowing blue highlight along the bottom of running tabs; fix the whale tail / line jumping back when the host refreshes and recalculates animation phase.
- **Download badge alignment**: the plugin info card now shows the rolling 18-month npm download count, matching the README `npm/d18m` badge and `dsh-context`; month-end dates are clamped correctly.
- **Config migration**: configs carry `schemaVersion`; the legacy default green `#22c55e` migrates once, and a green chosen afterwards in Settings is preserved.
- **Stability and performance**: fix locale switches not refreshing, settings unmount aborts causing a 30-second backoff, frozen paging widths leaking onto read tabs, missing failed/read fallback dot colours, plain-object status tables missing running sessions, and stale unread bookkeeping; inject one shared stylesheet, batch subscription recomputes in a microtask, and stop rebuilding the marquee observer on every snapshot.

See [CHANGELOG.md](CHANGELOG.md) for the full bilingual notes.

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
| `client.js` | generated client bundle (single file; built by `npm run build`, still committed) |
| `src/` | split client sources, concatenated into one factory in numbered order |
| `scripts/build-client.mjs` | dependency-free single-file build and `--check` validation |
| `index.js` | Host half: empty implementation that holds the plugin row |
| `cordis.patch.yml` | bundle patch that inserts the `dsh-titlebar-tabs` row |
| `locale/*.json` | plugin-manager title, description and detail page (zh / en) |
| `icon.svg` | plugin icon |
| `docs/DETAIL.md` | single-image plugin detail document |
| `docs/DETAIL.zh.md` | Chinese single-image plugin detail document |
| `docs/preview.svg` | feature image for the plugin detail page |
| `docs/BEHAVIOR.md` | behaviour details (criteria, ordering, closing semantics, fallbacks) |
| `CHANGELOG.md` | bilingual release history |
| `docs/SPLIT.md` | P3 split plan, task breakdown and acceptance gates |
| `test/model.test.mjs` | pure-logic regression tests |
| `test/browser.test.mjs` | real Chromium / Edge keyboard, focus, layout-reconnect and pager smoke tests; `npm run test:ui` |
| `tools/harness/` | render fixture: real React + real `client.js`, headless screenshots and interaction checks (development only, not shipped) |

`client.js` is still the single file DSH loads. Its sources live in `src/` for maintenance and
`npm run build` concatenates them back into the file; published packages do not include `src/` or `scripts/`.

## Development

```powershell
npm run build       # src/ -> client.js
npm run build:check # verify the generated file is current
npm test            # 25 pure-logic tests
npm run test:ui     # requires local Chrome / Edge
```

## Compatibility

`engines.dsh >= 0.3.0-rc.1`. Only public surfaces are used: `sessions.list`,
`uiSession.pendingInteractions`, `uiSession.sessionStatus`, `uiWorkspace.openSession`, the workspace
registry, `slots` registration and `plugins.bundle.config`, plus `@deepseek-ai/dsh-client-ui-primitives`'s
`FishLogo` (falls back to a state dot when unavailable). Missing services degrade individually; the Host half
has no routes and no background polling.

## License

[MIT](LICENSE)

Source: [github.com/zhufei1000/dsh-titlebar-tabs](https://github.com/zhufei1000/dsh-titlebar-tabs)
