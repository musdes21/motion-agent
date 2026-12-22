// Unit and integration tests. Never touches After Effects, an account or a paid service: test/live and test/manual are run by hand.
'use strict';
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'test'), files = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => path.join(dir, f));
process.exit(spawnSync(process.execPath, ['--test'].concat(files), { stdio: 'inherit' }).status);
