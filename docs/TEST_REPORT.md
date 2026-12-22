# Test report

22 December 2026. Windows 11, After Effects 2026 (26.5), Node 26.

## Passed

| Suite | Command | Result |
|---|---|---|
| Unit, host, services, build, installers | `npm test` | 57 of 57 |
| Interface in headless Edge, demo mode | `npm run test:ui` | All |
| Panel in real After Effects, stand-in engines | `node test/live/panel.js` | All |
| Library in real After Effects: applied motion compared with the preview | `node test/live/motions.js` | 39 motions, 279 values |
| Quick tools in real After Effects | `node test/live/quick.js` | 22 of 22 |
| The built package opens in After Effects 2026 | By hand | Opened, no errors in the log |

**What they cover:** streaming, modes, scope, approvals, plan editing, stop, retry, whole-request undo, refusal after a manual edit, signed-out card, Codex and Claude paths, chat storage, both languages, six panel widths in five views, contrast in both themes, keyboard, lost connection, 1,500 messages, beats from a generated click track, key encryption, log redaction, licence states, signed updates, install, upgrade, uninstall, refusal of foreign folders, identical bytes from two builds.

Screenshots of the interface were also checked by eye. Those in `marketing/screenshots/` come from the real panel in After Effects. The engine's words in them come from the stand-in, not from Claude or Codex.

## Stand-ins

- **Engines:** `test/fake/` replaces Claude Code and Codex, so that tests cost nothing. They speak the same output format.
- **After Effects:** `test/fake/ae.js` for the host tests.
- **After Effects 2020:** newer browser and Node features are removed before the tests run. This finds known differences. It is not After Effects 2020.
- **macOS:** the scripts ran in Git Bash on Windows with stand-ins for `defaults`, `xattr` and `security`.

## Not tested

| What | Why |
|---|---|
| Studio tools in real After Effects, above all the look of glass, gradients and the sphere (`node test/live/studio.js`) | After Effects was open on the owner's unsaved project. Their structure, timing and expression maths are tested with the stand-in |
| After Effects 2020 to 2025 | Not available: only 2026 is installed on the test computer |
| macOS, including Keychain and `.pkg` | No Mac |
| Real requests to Claude and Codex in the new version | They use paid credit; the owner has not approved it |
| Quality of the AI's results with the new system prompt | Same reason |
| Dictation with a real microphone and whisper.cpp | Not set up |
| Installing from the zip by double click, with its dialogs, into the real folder | The installer ran in quiet mode, in temporary folders and a temporary registry key |
| Signed packages | No certificate |
| Licence with a real server and purchase | No server |
| Screen readers | Names and roles are checked by script only |
| Long sessions, very large projects | Not measured |

## Incident

During development, one run of all test files also started the old `smoke-bridge.js`. It sent one real request to Claude on the owner's account. It failed at sign-in before any tool ran, so it probably used no credit; the usage page was not checked. The file is now in `test/manual/` and does nothing without `MA_ALLOW_PAID=1`.
