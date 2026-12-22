# Changelog

Versions follow [Semantic Versioning](https://semver.org).

## 1.0.0 (beta, not released)

### Added
- New interface: Assistant, Library, Tools, History and Settings, in Arabic and English, dark and light, for panels from 280 px wide.
- Chat, Plan and Agent modes. Chat and Plan are never offered a tool that changes the project.
- Scope (project, composition, selected layers), checked inside After Effects for every call.
- Undo for a whole request, refused when the project was edited since.
- Before and after comparison with zoom.
- Motion library: 39 motions, previews, settings, favourites, recents, presets, import and export.
- Quick tools that work without an AI engine.
- Studio tools for the panel and the assistant: cursor, proximity, match cut, camera path, grid/ring/sphere, live rectangle, glass, gradient, patterns, selection box and points, construction lines, scene review. Not yet tried in After Effects.
- Suggestions for the current selection, `@` mentions of layers and compositions, attachments, favourite prompts.
- Conversations saved on this computer: search, rename, pin, delete.
- First-run setup, connection check, copyable diagnostics without personal data.
- Installers and uninstallers for Windows and macOS, and a reproducible build.
- Structure for licences and signed update notices. Both are off in this build.

### Changed
- The Anthropic API key is kept in Windows data protection or the macOS Keychain. A key that 0.1 saved as plain text is moved there.
- The system prompt covers modes, scope, plans, the library and Arabic typography.
- Version 0.1's `install-win.ps1` and `install-mac.sh` are replaced.

### Fixed
- A tool that failed half way left part of its work in the project.
- Undo could take back the user's own edits.
- Deleting layers through Claude Code did not ask first.
- The local connection did not check the Host header, and its token stayed in a temporary file.
- Text with U+2028 or U+2029 broke the call to After Effects.
- Arabic paragraphs were justified to the wrong side, and mask paths were animated as spatial values.
- The installer deleted the target folder without checking what it was.

## 0.1.0

- First panel for After Effects with Codex and Claude Code.
