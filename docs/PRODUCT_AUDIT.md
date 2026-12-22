# Product audit

Research from December 2026. "Not verified" means that the page could not be opened or did not say.

## Market

| Product | What it is | Price seen | What it means for us |
|---|---|---|---|
| [Adobe AI Assistant](https://helpx.adobe.com/after-effects/using/after-effects-ai-assistant-overview.html) | Adobe's own assistant, beta. Expressions, organising, renaming, generated video | Uses credits | The largest risk. Adobe says it works best in English |
| [Extynt](https://github.com/extynt-plugin/extynt) | Open source, MIT. Native plug-in with plan cards, one undo, many providers | Free | Closest in function. AE 2025 and newer |
| [MotionAmigo](https://aescripts.com/motionamigo) | Panel that runs Claude Code or Codex | Not verified | Same basic idea |
| [Animation Composer](https://misterhorse.com/pricing) | Preset library | Free, or $16.50 to $19.90 a month | Preview quality and speed set expectations |
| [Motion Tools Pro](https://motiondesign.school) | Panels with 30+ scripts | Not shown | Compact visual controls |
| [Motion 4](https://mtmograph.com) | 40+ tools | $11 to $13 a month | Direct controls for easing |
| AEJuice, FX Console | Packs with previews; quick search and snapshots | Free tiers | Search and favourites |

Cursor, Claude Desktop, Codex Desktop and Raycast were looked at for patterns: modes, visible steps, approvals, keyboard use. No code, asset or identity was copied.

## Our place

1. **Arabic as a first language.** Interface, joined letters, line and word motions. None of the pages we read offers this.
2. **Safe in a real project.** Scope and permission are enforced in After Effects, and undo protects the user's own edits.
3. **Useful without AI.** Library and quick tools work offline.
4. **The customer's own account.** No resale of AI usage.
5. **Older versions.** 2020 to 2026, where the newest competitors start at 2025.

Weak points: far fewer motions than Animation Composer, dependence on two outside programs, and free competitors.

## Problems found in version 0.1

| Priority | Problem | State |
|---|---|---|
| High | A failed tool left half of its work | Fixed |
| High | Undo could remove the user's edits | Fixed |
| High | API key stored as plain text | Fixed, old key is moved |
| High | No Host check on the local connection, token file left behind | Fixed |
| High | Delete without question under Claude Code | Fixed |
| High | Installer deleted its target without checking | Fixed |
| Medium | No modes, scope or plan | Added |
| Medium | Raw tool names and errors in the chat | Friendly steps in both languages |
| Medium | Broken layout in narrow panels, weak Arabic alignment | Rebuilt and tested at six widths |
| Medium | Nothing works without an engine | Library and quick tools |
| Medium | Conversations lost on close | Saved locally |
| Low | Emoji as icons, no brand | Brand and icon set |

## Next, by value

1. Written answers from Anthropic and OpenAI about commercial use. See [COMMERCIAL_READINESS.md](../COMMERCIAL_READINESS.md).
2. Signing, macOS tests, and tests in After Effects 2020 to 2025.
3. A small beta with real users before a price is fixed.
4. More motions, first Arabic ones.
5. A plan for the time after CEP. No end date was found, but Adobe's newer platform is UXP.
