# MOONADO

![Moonado](media/cover.jpg)

**Start with a chicken. Finish with the Moon.** A 3D tornado game that runs in the browser, on phones and computers, in English, Spanish and Portuguese.

**Play: https://camgre-oss.github.io/moonado/**

## Run it on your computer

You need [Node.js](https://nodejs.org) 20 or newer.

```
git clone https://github.com/camgre-oss/moonado
cd moonado
npm start
```

Then open http://localhost:8123. The local version shows simulated ads, so you can try the rewards.

## Commands

| Command | What it does |
|---|---|
| `npm start` | Local server |
| `npm install` | Tools for building (only needed once) |
| `npm run build` | Creates `dist/` with one folder and one zip per destination |
| `npm test` | Checks the translations and lets a bot play 20 runs |
| `npm run vendor` | Rebuilds the trimmed three.js |

`npm run build` makes four versions: `web` (this page or your own domain), `crazygames-basic` (no ads), `crazygames` and `poki`.

For your own domain with Google ads, set `LINK=https://your-domain/` and `ADSENSE=ca-pub-…` before building.

Every push to `main` publishes the `web` version to GitHub Pages.

## Where things are

- `js/data.js`: balance, prices, upgrades and objects
- `js/sim.js`: the rules, without graphics
- `js/world.js`, `js/tornado.js`, `js/models.js`: graphics
- `js/ads.js`: ads for each platform
- `js/i18n.js`: texts

## Licence

© 2026 camgre-oss. All rights reserved: the code is public so that the page can be hosted here, not for reuse.

Bundled: [three.js](js/vendor/LICENSE-three.txt) (MIT) and [Barlow Condensed](fonts/LICENSE-Barlow.txt) (SIL Open Font License).
