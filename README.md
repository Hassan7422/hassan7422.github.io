# hassan7422.github.io

Personal portfolio site for Abdelrahman Hassan, junior .NET developer. Plain HTML and CSS, a small Node build script, and one short inline script that marks the nav item of the section in view.

## What this is

One page that answers three questions for someone hiring a junior .NET developer: what he can build, what he has actually built, and how to reach him. The project card describes a real team project (a Library Management System from the DEPI programme), states which part he wrote, and links to the repository. The site makes no claims it cannot point at.

## Why it is built this way

- **No framework, and almost no JavaScript.** The page is a single HTML file with one stylesheet plus about twenty lines of inline script that mark the nav item of the section in view. Nothing to hydrate, nothing to break on an old browser, and it loads in one round trip.
- **All copy lives in data files.** `data/site.json` holds the text, links and settings; `data/projects.json` holds the project cards. Templates contain no copy, so a wording change is a one-line edit and a rebuild, not a hunt through markup.
- **Adding a project is adding an object.** A card renders from its data, so a third project cannot break the layout of the two that are there.
- **Fonts are self-hosted.** Two `.woff2` files, served from this repository. The page makes no third-party requests, so there is no external font service in the request path and no cookie banner to need.
- **The build is a script, not a toolchain.** `build.mjs` reads the data, renders the template, copies the assets and writes the site at the repository root. No bundler, no dependencies, no lockfile.
- **The output is committed on purpose.** GitHub Pages serves the repository root of `main` exactly as it is, so there is no build step running on GitHub's side, no action to maintain and no Pages setting to keep in sync. What you see in the repository is what the site serves. The build only ever deletes and rewrites the files it owns, listed in `OUTPUTS` in `build.mjs`, so it cannot touch the source.

## Build it locally

Requires Node 18 or newer. No dependencies to install.

```bash
node build.mjs
```

The site is written to the repository root. Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

Layout checks (horizontal overflow, font loading, small tap targets) in headless Chrome at desktop, tablet and phone widths:

```bash
node tools/check.mjs index.html 1440 390 320
```

## Repository layout

```
build.mjs          build script: data + template -> the site at the root
index.html         the built page (generated, committed on purpose)
styles.css         the built stylesheet (generated)
data/
  site.json        all page copy, links, contact details, credentials
  projects.json    project cards, each with its own expander content
src/
  index.html       the template, with placeholders only
  styles.css       the stylesheet source
public/            files copied to the output: fonts, images, favicon
  img/             screenshots, code maps and certificates (the author's own)
fonts/  img/       copied from public/ by the build
tools/             build-free utilities: layout check, screenshots
```

## Editing the site

1. Change the copy in `data/site.json` or a card in `data/projects.json`.
2. Run `node build.mjs`.
3. Commit the data change and the regenerated files together (`git add -A`).

The build fails loudly if the template references a placeholder the data does not fill, so a typo in a key is caught before it reaches the page.

## Images

The screenshots, code maps and certificates in `public/img/` are the author's own, taken from the project repository and the programme certificates. They are not stock images or mockups. Each one is displayed at or below its native size, never upscaled.
