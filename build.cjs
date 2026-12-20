const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function build(esbuild, nodePaths = [], { output = __dirname } = {}) {
  const { outputFiles, metafile } = esbuild.buildSync({
    absWorkingDir: __dirname,
    entryPoints: ['src/main.js'],
    bundle: true,
    format: 'iife',
    nodePaths,
    write: false,
    metafile: true,
    loader: { '.png': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl', '.wav': 'dataurl' },
    minify: true,
    target: 'es2020'
  });

  const htmlPath = path.join(__dirname, 'index.html');
  // Normalize cache keys before hashing, otherwise every rebuild would
  // generate another release even when no source files changed.
  const html = fs.readFileSync(htmlPath, 'utf8').replace(/(href="[^"]+\.css)\?v=[a-f0-9]{12}"/g, '$1"');
  const scriptTag = /<script src="game[^"]*\.js(?:\?[^"]*)?"><\/script>/;
  if (!scriptTag.test(html)) throw new Error('Game script tag not found in index.html');

  const code = outputFiles[0].contents;
  const releaseHash = crypto.createHash('sha256').update(code).update(html.replace(scriptTag, '<script src="game.js"></script>'));
  const assets = [...new Set([...html.matchAll(/\b(?:src|href)="([^":]+)"/g)]
    .map(match => match[1]).filter(file => !/^game.*\.js$/.test(file)))];
  for (const file of assets) releaseHash.update(fs.readFileSync(path.join(__dirname, file)));
  const hash = releaseHash.digest('hex').slice(0, 12);
  const gameName = 'game-' + hash + '.js';
  const releaseHtml = html.replace(scriptTag, '<script src="' + gameName + '"></script>')
    .replace(/(href="[^"]+\.css)"/g, '$1?v=' + hash + '"');
  const playName = 'play-' + hash + '.html';
  fs.mkdirSync(output, { recursive: true });
  if (output === __dirname) {
    fs.writeFileSync(path.join(output, 'game.js'), code);
    fs.writeFileSync(path.join(output, playName), releaseHtml);
  } else {
    for (const entry of fs.readdirSync(output, { withFileTypes: true })) {
      if (entry.isFile() && /^game-[a-f0-9]{12}\.js$/.test(entry.name) && entry.name !== gameName) {
        fs.unlinkSync(path.join(output, entry.name));
      }
    }
    for (const file of [...assets, 'THIRD-PARTY-NOTICES.txt']) {
      const target = path.join(output, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(path.join(__dirname, file), target);
    }
  }
  fs.writeFileSync(path.join(output, gameName), code);
  fs.writeFileSync(path.join(output, 'index.html'), releaseHtml);
  console.log('Built ' + gameName + ' in ' + output);
  return { inputs: Object.keys(metafile.inputs), assets, gameName };
}

module.exports = build;
if (require.main === module) {
  build(require('esbuild'), [], { output: process.argv.includes('--dist') ? path.join(__dirname, 'dist') : __dirname });
}
