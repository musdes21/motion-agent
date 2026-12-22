# Motion Agent

An assistant panel for Adobe After Effects. Describe a motion in Arabic or English, and it builds it in your open project with ordinary layers and keyframes that you can edit. It runs on your own **Claude Code** or **Codex** installation and account.

**العربية:** لوحة داخل After Effects تبني الموشن من وصفك، بالعربية أو الإنجليزية، بطبقات وإطارات مفتاحية قابلة للتعديل. تعمل بحسابك أنت في Claude Code أو Codex. [دليل المستخدم بالعربية](USER_GUIDE.md#دليل-المستخدم)

| | |
|---|---|
| ![The assistant](marketing/screenshots/en-agent.png) | ![المساعد](marketing/screenshots/ar-plan.png) |

> Version 1.0.0 is a **beta**. The packages are not signed yet, and the product is not ready for sale. What is missing is listed in [COMMERCIAL_READINESS.md](COMMERCIAL_READINESS.md).

## What it does

- **Assistant** with three modes. Chat only reads. Plan writes a plan you edit and approve. Agent builds.
- **Scope** you choose: the entire project, the current composition or the selected layers. After Effects tools refuse anything outside it.
- **Undo the whole request** in one click. It refuses when you have edited the project since, so your own work is never undone.
- **Before and after** frames, rendered by After Effects.
- **Motion library**: 39 motions with live previews and settings. Works without an AI engine.
- **Quick tools**: align, distribute, fit, anchor, easing, stagger, sequence, overshoot, bounce, loop, wiggle, nulls, rename and more. Works without an AI engine.
- **Studio tools**: cursor, proximity, match cut, camera path, grid/ring/sphere, glass, gradient, patterns, design lines and a scene review. Built from ordinary layers. Not yet tried in After Effects.
- **Arabic**: right-to-left interface, joined letters kept intact, line and word animation made for Arabic.

## Requirements

- After Effects 2020 (17.0) to 2026. **Tested on After Effects 2026 on Windows 11 only.**
- For the assistant: Claude Code or Codex, installed and signed in with your own account.
- Optional: FFmpeg (beat detection, reference videos) and whisper.cpp (dictation).

## Install

See [INSTALLATION.md](INSTALLATION.md). In short: extract the zip, open `Install.cmd` (Windows) or `Install.command` (macOS), restart After Effects, then open **Window > Extensions > Motion Agent**.

## Development

```
npm install --ignore-scripts     # acorn, used by the tests only
npm test                         # unit, host and installer tests
npm run test:ui                  # the interface in headless Edge or Chrome
npm run build                    # packages in release/
```

Open `index.html` in a browser for a demo without After Effects. `scripts/dev-link.ps1` links the checkout into After Effects. Tests against a real After Effects are in `test/live/`; run them only in an empty, unsaved project.

`test/manual/smoke-bridge.js` sends a real request on your account. It does nothing unless `MA_ALLOW_PAID=1` is set.

## Documents

| For users | For the project |
|---|---|
| [User guide](USER_GUIDE.md) (العربية, English) | [Architecture](docs/ARCHITECTURE.md) |
| [Installation](INSTALLATION.md) | [Design system](docs/DESIGN_SYSTEM.md) |
| [Troubleshooting](TROUBLESHOOTING.md) | [Test report](docs/TEST_REPORT.md) |
| [Privacy](PRIVACY.md) | [Product audit](docs/PRODUCT_AUDIT.md) |
| [Changelog](CHANGELOG.md) | [Licensing](docs/LICENSING.md) |
| [Third-party licences](THIRD_PARTY_LICENSES.md) | [Commercial readiness](COMMERCIAL_READINESS.md), [release checklist](RELEASE_CHECKLIST.md), [status](DEVELOPMENT_STATUS.md) |

## Licence

The repository has no licence file. Without one, nobody else has permission to copy or sell the code. The owner has to decide this before release: see [COMMERCIAL_READINESS.md](COMMERCIAL_READINESS.md).

Motion Agent is an independent product. It is not made or endorsed by Adobe, Anthropic or OpenAI.
