// Draws the PNG files that CEP and the installers need from the SVG brand files, with headless Edge or Chrome.
'use strict';
const fs = require('fs'), path = require('path');
const { launch } = require('../test/ui/browser.js');
const dir = path.join(__dirname, '..', 'assets', 'brand');
const JOBS = [['mark-mono.svg', 'panel-dark', 23, '#2b2b30'], ['mark-mono.svg', 'panel-light', 23, '#d6d6dd'], ['app-icon.svg', 'app-icon-128', 128], ['app-icon.svg', 'app-icon-512', 512]];
(async () => {
  const p = await launch(); await p.open('fast=1');
  for (const [svg, name, size, color] of JOBS) for (const k of name.startsWith('panel') ? [1, 2] : [1]) {
    let src = fs.readFileSync(path.join(dir, svg), 'utf8'); if (color) src = src.replace(/currentColor|#000(000)?\b/g, color);
    const url = await p.run(`new Promise(function(ok,no){var i=new Image();i.onload=function(){var c=document.createElement('canvas'),s=${size * k};c.width=c.height=s;var r=Math.min(s/i.width,s/i.height)*${color ? 0.86 : 1};c.getContext('2d').drawImage(i,(s-i.width*r)/2,(s-i.height*r)/2,i.width*r,i.height*r);ok(c.toDataURL('image/png'))};i.onerror=no;i.src='data:image/svg+xml;base64,${Buffer.from(src).toString('base64')}'})`);
    fs.writeFileSync(path.join(dir, name + (k === 2 ? '@2X' : '') + '.png'), Buffer.from(url.split(',')[1], 'base64'));
  }
  await p.close(); console.log('Wrote the PNG files to assets/brand');
})();
