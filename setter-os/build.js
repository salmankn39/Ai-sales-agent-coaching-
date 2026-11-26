// Builds the single-file SETTER OS page from src/.
//   dist/setter-os.html            the Artifact page (no doctype: the Artifact host adds the skeleton)
//   dist/setter-os-standalone.html same app wrapped in a full HTML document, for local testing or self-hosting
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, 'src');
const read = f => fs.readFileSync(path.join(src, f), 'utf8');
const html = ['01-head.html', '02-style2.html', '03-shell.html'].map(read).join('\n');
const js = fs.readdirSync(src).filter(f => f.endsWith('.js')).sort().map(read).join('\n');
const page = html + '\n<script>\n(function () {\n\'use strict\';\n' + js + '\n})();\n</script>\n';
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist', 'setter-os.html'), page);
const reset = ':root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font-size:14px;font-family:system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}';
const standalone = '<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>' + reset + '</style></head><body>' + page + '</body></html>\n';
fs.writeFileSync(path.join(__dirname, 'dist', 'setter-os-standalone.html'), standalone);
console.log('built', (page.length / 1024).toFixed(1) + ' KB');
