/* Motion Agent: the few things that the Node inside After Effects 2020 (8.6) does differently. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/** Create a folder and its parents. The option for this came with Node 10.12. */
function makeDir(dir, mode) {
  try { if (fs.statSync(dir).isDirectory()) return; } catch (e) { /* not there yet */ }
  const up = path.dirname(dir);
  if (up !== dir) makeDir(up, mode);
  try { fs.mkdirSync(dir, mode === undefined ? 0o777 : mode); } catch (e) { if (e.code !== 'EEXIST') throw e; }
}
/** Check an ECDSA P-256 / SHA-256 signature (DER). Ed25519 would need Node 12. */
function verified(text, publicKey, signature) {
  return crypto.createVerify('sha256').update(String(text)).verify(publicKey, signature);
}
module.exports = { makeDir, verified };
