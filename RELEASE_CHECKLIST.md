# Release checklist

## Every release

- [ ] Same version in `package.json`, `config/product.json` and `CSXS/manifest.xml`, and an entry in `CHANGELOG.md`
- [ ] `npm test` and `npm run test:ui` pass
- [ ] In an **empty, unsaved** After Effects project: `node test/live/panel.js`, `motions.js`, `quick.js`
- [ ] One real request each with Claude and Codex (uses credit)
- [ ] `npm run build` twice gives the same `SHA256SUMS.txt` (unsigned build)
- [ ] Install, open, upgrade and uninstall from the zip on a clean computer
- [ ] No secrets and no demo files in the package (the build checks this)
- [ ] Screenshots are current: `node scripts/marketing-shots.js`

## Before the first sale

- [ ] All points in [COMMERCIAL_READINESS.md](COMMERCIAL_READINESS.md)
- [ ] `channel` is `stable`, support and documentation links are right
- [ ] macOS 13 or newer on Apple silicon and Intel
- [ ] After Effects 2020, 2021, 2022, 2023, 2024, 2025, 2026
- [ ] Signed `.zxp` installs with `PlayerDebugMode` off

## Signing

```
set MA_ZXPSIGN=C:\tools\ZXPSignCmd.exe
set MA_CERT=C:\private\certificate.p12
set MA_CERT_PASSWORD=...
npm run build
```

Keep the certificate and password outside the repository. On a Mac, then run `bash install/macos/build-pkg.sh "Developer ID Installer: ..."` and notarise.

## Updates

1. Create a P-256 key pair once. Put the public key in `updates.publicKey`.
2. Publish the manifest over HTTPS: `{payload, signature}`, where payload is `{version, url, sha256, notes, minAE}` as a JSON string.
3. The panel shows the new version and opens the download page. It never installs anything itself.
