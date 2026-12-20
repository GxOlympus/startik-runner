# STARTIK RUNNER

A 3D endless runner with branching sky roads, coins, zip lines, flight and checkpoint quizzes. Created by [GX](https://x.com/GxOlympus).

## Build and play

Use Node.js 24 or newer. From the repository root, run:

```sh
npm ci
npm run check
```

Open `dist/index.html` in a browser with WebGL. The generated `dist/` folder is the complete static site. Keep its relative paths intact if serving it from a subdirectory or deploying it to a static host. A live server is optional for local play.

- `npm run build` creates the static site in `dist/`.
- `npm test` checks the course, collision rules, camera, controls, checkpoint models, bonuses and local tournament storage.
- `npm run verify` checks the built HTML, bundle and assets.

The GitHub workflow runs these checks on pushes and pull requests.

## Controls

- `A` and `D` or Left and Right steer. `W`, Up or Space jumps. Hold `S` or Down to slide.
- Press `W`, Up or Space to grab a zip line. Tap the same key repeatedly to keep your grip.
- In the plane, `A` and `D` bank, `W` climbs and `S` descends. Use `W` to brake under the parachute and `S` to descend faster.
- Answer checkpoint questions with `1`–`3` or click an answer. `Esc` pauses a practice run.
- On touch screens, drag to steer, swipe to jump or slide, or use the on-screen buttons.

## Tournament

Practice has unlimited retries. The Cup gives each name three attempts. Standings rank by coins and use distance to break ties. Scores and attempts are stored in the current browser. Players on different devices have separate tables.

See [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt) for the Three.js notice.
