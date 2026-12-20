const fs = require('fs');
const path = require('path');
const assert = require('assert');
const base = process.argv[2] || path.join('outputs', 'startik-flow');
const site = process.argv[3] || base;
const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
const source = fs.readFileSync(path.join(base, 'src', 'main.js'), 'utf8');
const releaseName = html.match(/<script src="(game-[a-f0-9]{12}\.js)"><\/script>/)?.[1];
assert(releaseName, 'The page must load its uniquely named release script');
const bundle = fs.readFileSync(path.join(site, releaseName), 'utf8');
if (site === base) {
  assert.equal(fs.readFileSync(path.join(base, 'game.js'), 'utf8'), bundle,
    'The page must point at the current game build');
  const playName = releaseName.replace('game-', 'play-').replace('.js', '.html');
  assert.equal(fs.readFileSync(path.join(base, playName), 'utf8'), html,
    'The release page must match index.html');
}
for (const [, url] of html.matchAll(/\b(?:src|href)="([^":]+)"/g)) {
  const [file, version] = url.split('?');
  if (file.endsWith('.css')) assert.equal(version, 'v=' + releaseName.slice(5, 17), 'CSS and JS release must match');
  assert(fs.statSync(path.join(site, file)).size > 0, 'Missing asset in release: ' + file);
}
assert(fs.statSync(path.join(site, 'THIRD-PARTY-NOTICES.txt')).size > 0);
assert(html.includes('<title>STARTIK RUNNER</title>'));
assert(!html.includes('wordmark-runner') && html.includes('<h1 id="heroTitle">Startik <span>Runner</span></h1>'));
assert(html.includes('href="https://x.com/GxOlympus"'));
for (const asset of ['assets/gx-creator.png', 'assets/background-music-boosted.mp3']) {
  assert(html.includes('src="' + asset + '"') && fs.statSync(path.join(base, asset)).size > 1000);
}
assert(html.includes('id="leaderboardList"'));
assert(html.includes('id="pointCount"'));
assert(!html.includes('RUNNING WITH'));
assert(!html.includes('id="sessionLabel"'));
assert(!source.includes('RUNNING WITH'));
assert(!html.includes('id="routePrompt"'));
assert(!source.includes('routePrompt'));
assert(!html.includes('TIME LEFT'));
assert(!source.includes('RUN_SECONDS'));
for (const match of source.matchAll(/\$\('([^']+)'\)/g)) {
  assert(html.includes(`id="${match[1]}"`), `Missing HTML id: ${match[1]}`);
}
for (const file of ['index.html', 'style.css', 'src/main.js', 'src/questions.mjs', 'src/path.mjs', 'src/world.js', 'src/rules.mjs', 'src/routes.mjs', 'src/leaderboard.mjs', 'src/tournament.mjs', 'package.json']) {
  assert(fs.existsSync(path.join(base, file)), `Missing file: ${file}`);
}
assert(!source.includes('coin.png'));
assert(source.includes('startik-mascot.png'));
assert(html.includes('id="quizScreen"'));
assert(html.includes('id="quizAnswers"'));
for (const file of ['mascots.png', 'campus-ambassador.webp', 'startik-card.png', 'wanted.png', 'startik-mascot.png', 'startale-mark.jpg', 'shield-usdc.png', 'star-points.png']) assert(fs.existsSync(path.join(base, 'assets', file)), `Missing billboard image: ${file}`);
const embeddedImages = [...bundle.matchAll(/data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=]+)/g)];
assert.equal(embeddedImages.length, 18, 'All billboard and quiz images must be embedded for local file play');
assert(embeddedImages.every(match => Buffer.from(match[1], 'base64').length > 1000));
for (const image of ['friends', 'gm', 'usdsc', 'astr', 'ip-vault', 'ramz', 'jerad', 'puppet', 'gx', 'mini-apps']) {
  const original = fs.readFileSync(path.join(base, 'assets', `quiz-${image}.png`));
  assert(bundle.includes(original.toString('base64')), `${image} retains its original image bytes`);
}
assert(bundle.includes('data:image/svg+xml'), 'the ipUSD vector is included without an external request');
const coinAudio = fs.readFileSync(path.join(base, 'assets', 'coin-pickup.wav'));
assert(bundle.includes(coinAudio.toString('base64')), 'the exact coin sound is embedded for instant local playback');
assert(html.includes('href="quiz.css?v=') && fs.existsSync(path.join(base, 'quiz.css')));
assert(!bundle.includes('assets/campus-ambassador.webp'));
assert(!source.includes('pizza'));
assert(!fs.existsSync(path.join(base, 'src', 'pizza.js')));
assert(!fs.existsSync(path.join(base, 'assets', 'startale-gradient.png')));
assert(!fs.readFileSync(path.join(base, 'style.css'), 'utf8').includes('startale-gradient.png'));
assert(!/[А-Яа-яЁё]/.test(html));
assert(!/[А-Яа-яЁё]/.test(source));
assert(!source.includes('const plaque'));
console.log('HTML bindings, files, and background-free coin source passed.');
