// Takes away what Node 8.6 (After Effects 2020) does not have. Loaded with -r before a test file. It copies the known
// differences only; it is not the real old Node.
'use strict';
const fs = require('fs'), crypto = require('crypto'), mk = fs.mkdirSync;
fs.mkdirSync = (p, o) => { if (o && typeof o === 'object' && /[\\/]motion-agent[\\/]node[\\/]/.test(new Error().stack.split('\n')[2])) throw new Error('mkdir options need Node 10.12'); return mk(p, o); };
delete Promise.prototype.finally; delete Promise.allSettled; delete Promise.any;
for (const k of ['flat', 'flatMap', 'at', 'findLast']) delete Array.prototype[k];
for (const k of ['matchAll', 'trimStart', 'trimEnd', 'replaceAll', 'at']) delete String.prototype[k];
delete Object.fromEntries; delete global.URL; delete global.queueMicrotask; delete global.TextDecoder; delete global.AbortController;
const own = crypto.verify; crypto.verify = function () { if (/[\\/]node[\\/]/.test(new Error().stack.split('\n')[2]) && !/node:/.test(new Error().stack.split('\n')[2])) throw new Error('crypto.verify needs Node 12'); return own.apply(crypto, arguments); };
