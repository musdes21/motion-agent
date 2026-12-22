/* The seam between Motion Agent and whichever license server is chosen. HTTPS + JSON only.
   POST {server}/activate|trial|validate|deactivate|devices. A 4xx reply {error} is a refusal; anything else is "offline". */
'use strict';
const https = require('https');

function post(url, body, timeout) {
  return new Promise((resolve, reject) => {
    if (!/^https:\/\//.test(url)) { reject(new Error('The license server must use HTTPS.')); return; }
    const data = Buffer.from(JSON.stringify(body));
    const req = https.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': data.length }, timeout: timeout || 15000 }, (res) => {
      let s = '';
      res.setEncoding('utf8');
      res.on('data', (d) => { s += d; if (s.length > 100000) req.destroy(new Error('Reply too large')); });
      res.on('end', () => {
        let j = null;
        try { j = JSON.parse(s); } catch (e) { /* not ours */ }
        if (res.statusCode === 200 && j) return resolve(j);
        const err = new Error((j && j.error) || 'The license server could not be reached.');
        err.refused = res.statusCode >= 400 && res.statusCode < 500 && !!(j && j.error);
        reject(err);
      });
    });
    req.on('timeout', () => req.destroy(new Error('The license server did not answer.')));
    req.on('error', reject);
    req.end(data);
  });
}
function httpProvider(server) {
  const base = String(server).replace(/\/+$/, '');
  const call = (name) => (body) => post(base + '/' + name, body);
  return { activate: call('activate'), trial: call('trial'), validate: call('validate'), deactivate: call('deactivate'), devices: call('devices') };
}
module.exports = { httpProvider, post };
