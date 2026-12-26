# Next Move for Torn

A phone-friendly helper for Torn City. It reads your account through Torn's official API, ranks what is worth doing next, and links to the right Torn page. It never acts in the game.

Fan-made. Not made or endorsed by Torn.

## Your API key

You type the key into the page. It is stored only in that browser and sent only to `api.torn.com`. Never commit a key to this repository.

## Money advisor

The Money page compares the city bank, the Cayman bank and stock blocks, then lists what to move. The idea comes from [The Brain Portfolio Advisor](https://greasyfork.org/en/scripts/588859-the-brain-portfolio-advisor) by hawkmanw (MIT). No code was copied.

## Layout

- `docs/` is the finished website: plain files with relative links, so any static host can serve it.
- `src/` is the source. Run `python3 src/build.py` to rebuild `docs/` (needs Pillow).
- Tests: `node src/test.js`, and `node src/ui.test.js` (needs Playwright and Chrome).

## Hosting on GitHub Pages

Settings > Pages > Deploy from a branch > `main` and `/docs`.

## Adding a Cloudflare sign-in later

No code changes are needed.

1. In the Cloudflare dashboard, open Workers & Pages and create a Pages project from this repository. Leave the build command empty and set the build output directory to `docs`.
2. In the project, go to Settings and turn on the access policy. By default it covers preview addresses only.
3. To cover the main `pages.dev` address too, follow "Enable Access on your `*.pages.dev` domain" in [Cloudflare's guide](https://developers.cloudflare.com/pages/platform/known-issues/). Allow only your own email address.
4. Open the address in a private window and check that it asks you to sign in.
5. Turn GitHub Pages off in this repository's settings, then make the repository private.
6. Open the new address on your phone, enter your key again, and add it to your home screen. Saved data belongs to one web address, so it does not move across.
