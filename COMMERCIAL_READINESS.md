# Commercial readiness

**Not ready for sale.** The product works in After Effects 2026 on Windows with stand-in engines. The points below must be closed first.

## Blocks the sale

| # | What | Who |
|---|---|---|
| 1 | **Written confirmation from Anthropic and OpenAI** (below) | Owner |
| 2 | Tests with real Claude and Codex requests | Owner approves the cost |
| 3 | Tests on macOS | Needs a Mac |
| 4 | Tests in After Effects 2020 to 2025, or a smaller promise | Needs the versions |
| 5 | Signed package, so that customers do not need `PlayerDebugMode` | Owner buys a certificate |
| 6 | Payment, licence server, end-to-end test | Owner opens accounts; see [docs/LICENSING.md](docs/LICENSING.md) |
| 7 | Terms, EULA and privacy policy reviewed by a lawyer | Lawyer |
| 8 | Repository licence and visibility | Owner |
| 9 | Name and trademark search for "Motion Agent" | Lawyer |
| 10 | Support address, website and update server | Owner |

## Claude and Codex

The product contains neither program. It starts the one the customer installed, with the customer's account. What we read in December 2026:

**Anthropic** ([legal page](https://code.claude.com/docs/en/legal-and-compliance))
- Running or preinstalling Claude Code in a product falls under the Commercial Terms. The program must stay unmodified.
- Products of third parties may not offer claude.ai sign-in, route requests through plan accounts, or collect tokens. Developers of products should use API keys.
- A user may sign in to the unmodified program with their own subscription.
- The product may say in plain text that it runs Claude Code. The name and logo may not be part of the product's name or logo.

**It is not stated whether a paid panel that starts the customer's own Claude Code is allowed with a subscription.** The panel has a button that starts Claude Code's own sign-in, which is part of the question.

**OpenAI** ([Codex authentication](https://learn.chatgpt.com/docs/auth))
- An API key is recommended for use by programs. Reuse of a ChatGPT sign-in by a paid third-party product was not addressed in what we could read.

**Suggested question to both:** "We sell an After Effects panel. It contains no part of your software. It starts the unmodified command-line program that the customer installed and signed in to. May the customer use it with a subscription, or only with an API key?"

**If the answer is no:** Claude already works with an API key. For Codex the same would have to be added. The sign-in button can be removed.

## Signing

- Adobe's ZXPSignCmd accepts a self-signed certificate. It removes the need for `PlayerDebugMode` but proves no identity. Always add a timestamp, with version 4.1.3 or newer.
- Windows: a code-signing certificate avoids the unknown publisher warning for an installer program. The present installer is a script.
- macOS: an Apple Developer account, for signing and notarising the `.pkg`.
- Customers install a `.zxp` with a ZXP installer, or through Adobe Exchange after review.

`npm run build` signs when `MA_ZXPSIGN`, `MA_CERT` and `MA_CERT_PASSWORD` are set. This path has not been run.

## Repository

It is public and has no licence. Everyone can read the code, but has no permission to use it. For a paid product, choose:

- **Private and proprietary** (suggested): make the repository private before release and add the EULA. Copies made earlier stay outside your control.
- **Open core**: publish the panel, sell library packs and support.

No licence file was added, because this is the owner's decision.

## Other risks

- Adobe's own assistant may cover much of this. Arabic, scope, undo and old versions are the difference.
- CEP is an older platform. No end date was found.
- Updates of Claude Code or Codex can change their output format. Keep the parsers tested.
