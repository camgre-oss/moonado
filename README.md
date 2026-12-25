# MOONADO

![Moonado](media/cover.jpg)

**Lasso the Moon.** You are a scribble that gets loose on the front page of the local paper. The line you draw stays wet for a moment: close a loop and you swallow everything inside. Start with hens, move up to houses, finish with the Moon.

A 3D game for the browser, on phones and computers, in English, Spanish and Portuguese.

**Play: https://camgre-oss.github.io/moonado/** · [en español](https://camgre-oss.github.io/moonado/es/) · [em português](https://camgre-oss.github.io/moonado/pt/)

Write the name of your town and it goes on the paper, on the map and on the clipping you share. A link such as [`?t=Teruel`](https://camgre-oss.github.io/moonado/es/?t=Teruel) starts there.

## Run it on your computer

You need [Node.js](https://nodejs.org) 20 or newer.

On Windows, with [GitHub Desktop](https://desktop.github.com): press **Code > Open with GitHub Desktop** on this page and clone it, then **Repository > Show in Explorer** and double-click `play.cmd`. It opens the game in your browser.

With a terminal, on any system:

```
git clone https://github.com/camgre-oss/moonado
cd moonado
npm start
```

Then open http://localhost:8123.

The local version shows pretend ads, so you can try the rewards.

## Commands

| Command | What it does |
|---|---|
| `npm start` | Local server |
| `npm install` | Tools for building (only needed once) |
| `npm run build` | Creates `dist/` with one folder and one zip per destination |
| `npm test` | Checks the translations and has bots play until they have caught three Moons |
| `npm run vendor` | Rebuilds the trimmed three.js |
| `npm run check` | Plays the real game in a browser, tries every ad SDK with stand-ins and opens the web version (build first) |
| `node tools/check-live.cjs <address>` | Opens a published copy and plays a run |
| `npm run trailers -- es` | Makes a video in `media/`: `es`, `en`, `pt` (vertical), `wide` or `tall` (for portals) |
| `npm run screens -- dist/screens` | Pictures of every screen, in that folder |

The last four need [Playwright](https://playwright.dev) once: `npm install --no-save playwright@1.63.0 && npx playwright install chromium`. The videos also need [ffmpeg](https://ffmpeg.org).

`npm run build` makes four versions: `web` (this page or your own domain), `crazygames-basic` (no ads), `crazygames` and `poki`.

For your own domain with Google ads, set `LINK=https://your-domain/` and `ADSENSE=ca-pub-…` before building (in the Windows command prompt, `set LINK=https://your-domain/` on a line of its own).

To count visits, runs, minutes and returns without cookies, make a free [GoatCounter](https://www.goatcounter.com) account and set `COUNT=https://NAME.goatcounter.com/count`. For the page on GitHub, save it as a variable called `COUNT` under Settings > Secrets and variables > Actions > Variables.

`wrangler.jsonc` is for hosting it free on Cloudflare: import the repository there with `npm run build` as the build command and add a build variable `LINK` with the address it will have, or shared links show no picture.

Every push to `main` goes through all the checks on GitHub. If they pass, the `web` version is published to GitHub Pages and checked once more there.

## A clip about your town

On GitHub, open **Actions > Town clip > Run workflow**, type a town and wait about ten minutes: the video is at the bottom of the page of the finished run. On your computer: `npm run trailers -- es Teruel`.

The name of the town picks the colour of the paper, the words, the headline and the streets, so no two towns look alike by accident. For another version of the same town, add a number from 0 to 399.

## Where things are

- `js/data.js`: balance, prices, upgrades and objects
- `js/sim.js`: the rules, without graphics
- `js/print.js`: the inks, dots and outlines everything is printed with
- `js/pen.js`, `js/tornado.js`, `js/doodle.js`: everything drawn in biro
- `js/models.js`, `js/world.js`, `js/moon.js`: the town and the Moon
- `js/ads.js`: ads for each platform
- `js/count.js`: the optional visit counter
- `js/i18n.js`: texts

## Licence

© 2026 camgre-oss. All rights reserved: the code is public so that the page can be hosted here, not for reuse.

Bundled: [three.js](js/vendor/LICENSE-three.txt) (MIT) and four typefaces under the SIL Open Font License: [Holtwood One SC](fonts/LICENSE-holtwood-one-sc.txt), [League Gothic](fonts/LICENSE-league-gothic.txt), [Old Standard TT](fonts/LICENSE-old-standard-tt.txt) and [Covered By Your Grace](fonts/LICENSE-covered-by-your-grace.txt).
