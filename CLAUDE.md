# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project

A personal portfolio website: plain static HTML, CSS and JavaScript, deployed to GitHub Pages.

## Hard constraints

- **No Node.js.** No `package.json`, npm/npx, bundlers, or tooling that needs Node.
- **No build step.** The files in the repo are exactly what gets served.
- **No server-side code.** GitHub Pages only serves static files.
- **No frameworks** (React, Tailwind, etc.) unless explicitly requested. Use semantic HTML, modern CSS and vanilla JS.

## Structure

Create files as they are needed, following this layout:

```
index.html          Home page (must stay at the repo root)
404.html            Custom not-found page, served automatically by GitHub Pages
.nojekyll           Empty file; disables Jekyll processing
css/style.css       Styles
js/main.js          Scripts
assets/             Images, fonts, résumé PDF
```

## Local preview

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000. There are no build, lint or test commands.

## Conventions

- **Paths:** use relative URLs (`css/style.css`, not `/css/style.css`). Project sites are served from `/<repo>/`, so root-relative paths break. Exception: `404.html` can be served at any URL depth, so its links and assets need the full deployed base path, or inline styles.
- **Filenames:** lowercase, hyphen-separated. GitHub Pages is case-sensitive.
- **CSS:** define colors, spacing and fonts as custom properties in `:root`. Write mobile-first.
- **JS:** load with `defer`. Content and navigation must work without JavaScript.
- **Accessibility:** semantic landmarks, one `<h1>` per page, `alt` on images, visible focus states, sufficient contrast, and respect for `prefers-reduced-motion`.
- **Images:** compress them, prefer WebP or SVG, set `width` and `height`, and use `loading="lazy"` below the fold.
- **Metadata:** every page needs `lang`, a viewport tag, a title, a description and Open Graph tags. `og:image` must be an absolute URL.

## Content

- Never invent biographical details, projects, employers, metrics or testimonials. Ask, or leave an obvious `TODO` placeholder.
- Everything committed is public once deployed. Never commit secrets or API keys, and ask before adding personal contact details.
- A contact form needs a third-party service; default to a `mailto:` link or social links.

## Deployment

GitHub Pages deploys from the root of the `main` branch (Settings → Pages → Deploy from a branch → `main` / `/ (root)`). Pushing to `main` publishes the site, so preview locally first.

- `<username>.github.io` repo → `https://<username>.github.io/`
- Any other repo → `https://<username>.github.io/<repo>/`
- A custom domain requires a `CNAME` file at the root containing the domain.
