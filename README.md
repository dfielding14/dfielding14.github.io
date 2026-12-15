# dfielding14.github.io

Personal academic website for Drummond B. Fielding.

## Local Development

```bash
brew install ruby@3.3
export PATH="/opt/homebrew/opt/ruby@3.3/bin:$PATH"
bundle install
bundle exec jekyll serve
```

Site runs at http://localhost:4000/

To check local links, private file exclusions, and remote resources in the rendered pages, run

```bash
bundle exec jekyll build
bundle exec ruby scripts/validate_site.rb
```

## Structure

- `index.html` - Home page content
- `research.html`, `group-policies.html`, `cv.html` - Long-form page content
- `_data/` - High-churn content for navigation, group members, talks, teaching, movies, and opportunities
- `_includes/` - Shared head, nav, footer, figure, and video embed templates
- `_layouts/` - Base shell plus page/home layouts
- `_sass/` - Split Sass partials for tokens, base styles, layout, components, and page-level rules
- `assets/js/site.js` - Navigation, dropdowns, and click-to-load video players
- `scripts/validate_site.rb` - Local asset and publication sanity checks
- `solfege-flight/` - Standalone mini-app with its own assets, CSS, and JS
- `speedread/` - Unlinked speed reader at `/speedread/`; clipboard, text, Markdown, and PDF processing stay in the browser. Excluded from the sitemap and marked `noindex,nofollow`, but publicly accessible by URL.

Validate SpeedReader after building with `node scripts/check_speedread.mjs`. PDF import lazy-loads the bundled Mozilla PDF.js; its version, upstream source, and license are recorded in `speedread/vendor/pdfjs/`. No Python server is deployed.

The main site and ledger serve WOFF2 copies of the Syne and Manrope fonts from `assets/fonts/`. SpeedReader keeps the original variable fonts, source information, and licenses in `speedread/fonts/`.

Math uses bundled KaTeX and local fonts (`speedread/vendor/katex/`). `$...$` and `\(...\)` remain whole inline expressions with extra reading time. `$$...$$`, `\[...\]`, and supported standalone `equation`, `align`, and `gather` environments hold until Space / Continue by default; uncheck **Hold display equations** for timed playback. **Try math** demonstrates fractions, integrals, aligned equations, and matrices. Math works regardless of Markdown cleanup; code stays literal.

Missing delimiters and unsupported LaTeX show the original source with a warning and pause playback; they are never silently repaired. Close `$$` with `$$`, not `##`. Wide equations scroll at a readable size. Use the original LaTeX/Markdown from a response for reliable math: PDF text extraction cannot reconstruct LaTeX from typeset formulas. KaTeX's URL, image, and HTML commands are disabled, and rendering makes no remote requests.

## Visitor privacy

The site has no site-wide analytics or session replay. Keep `ledger_invites.txt` out of Git and the Jekyll output. The ledger calls Supabase directly when someone uses an invite or resumes a session.

When adding a YouTube or Vimeo video to `_data/media.yml` or `_data/talks.yml`, save its thumbnail as `images/video-posters/<video-id>.jpg`. Only the selected player loads when a visitor presses Play. Without JavaScript the poster links to the video on its host.

### CV activity

In production the home and CV pages use `cv_download_origin` for the two CV variants. The Cloudflare Worker redirects to the current PDFs on GitHub Pages. The CV page also offers direct links. Development builds, direct PDF URLs, and the publication list bypass the log. Keep the document paths in `_data/site.yml` unchanged for the weekly CV sync.

The private log at `/activity` on the Worker shows requests in Eastern time. Records expire on Cloudflare after 90 days. The application stores the minute, document, approximate city/region/country and network operator. It skips Do Not Track, Global Privacy Control, range requests, and common bots and prefetches. Requests may still include automated previews or repeated clicks.

Every three days, `/usr/bin/python3 scripts/cv-activity/sync.py` appends new requests to the private `~/CV-downloads.log` indefinitely. It reads the dashboard password from `~/.config/dbf-cv-activity/password.txt`. Both files stay outside the website.

Run `node --test scripts/cv-activity/worker.test.mjs` to check the Worker. It deploys separately from Jekyll as `cv-downloads` with `nodejs_compat`, Workers KV binding `ACTIVITY` (namespace `cv-downloads-90d`) and secret `ACTIVITY_AUTH_SHA256` (the hex SHA-256 digest of the complete HTTP Basic authorization header). Keep credentials outside Git and leave request logging and tracing disabled.
