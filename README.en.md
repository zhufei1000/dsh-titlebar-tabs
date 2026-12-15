# dsh-titlebar-tabs

Session tabs in the DeepSeek Harness titlebar. Five states read at a glance:

| State | Icon |
|---|---|
| Running | blue DeepSeek whale tail, swishing side to side |
| Waiting for your choice (approval / plan review / question) | amber dot |
| Finished with an error | red shark |
| Finished, unread | green shark |
| Finished, read | default-colour shark |

Order is **needs-you > running > failed > unread > read**. Running Sessions are ordered by start time,
newest first: the turn that started most recently sits furthest left.

- **Overflow with `>`**: hidden Sessions are pulled out one at a time; press again to collapse. The button
  only appears when something actually overflows.
- **`∨`** lists every hidden Session: the ones that did not fit, the past N days (2 by default, 1–30) grouped
  by calendar day, and closed tabs you can restore with one click.
- **Click a tab** to jump to that Session and scroll the left sidebar to its row (expanding a collapsed
  workspace first). Turn this off in Settings if you prefer the sidebar to stay still.
- **Hover** shows the title, workspace and state. Each tab closes on its own with `×`; a closed Session
  returns when it starts another turn.
- **Windows desktop**: the caption and the first tab align with the right edge of the left sidebar and follow
  it while the sidebar is dragged or collapsed.
- **Settings**: caption text; caption color (state green by default); font size (follows the app by default —
  the caption uses DSH's Font size setting, and Session tabs match the left sidebar's Session rows; pick a
  fixed 9–20 px to override both); selected tab outline color (whale-tail blue by default); visible tabs
  (1–12); finished Sessions listed (0–20); days kept in `∨` (1–30); sidebar scrolling; and "needs your
  choice" ahead of running.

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
| `cordis.patch.yml` | bundle patch that inserts the `session-tabs` row |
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
