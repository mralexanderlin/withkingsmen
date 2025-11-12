# withkingsmen — GitHub Pages starter

This repo is a clean, static starter for moving **withkingsmen.com** from Squarespace to GitHub Pages.

## Files
- `index.html` — Home page (edit sections + links)
- `styles.css` — Minimal theme (brand colors easy to tweak)
- `assets/logo.svg` — Placeholder logo
- `404.html` — Friendly not‑found page
- `.nojekyll` — Disables Jekyll processing (keeps things static)
- `CNAME` — Custom domain for GitHub Pages

## Quick deploy
1. Create a repo on GitHub (any name). Push these files to the root of the `main` branch.
2. In **Settings → Pages**, set:
   - Source: **Deploy from a branch**
   - Branch: `main` / **root**
3. Add your custom domain under **Settings → Pages**: `withkingsmen.com`.
4. Ensure `CNAME` exists in the repo with `withkingsmen.com` inside.
5. Point DNS for the apex domain to GitHub (add A records + AAAA records). See below.

## DNS for withkingsmen.com
At Squarespace (or wherever your domain’s DNS is managed):

- **A records** (apex): `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
- **AAAA records** (optional IPv6): add the four GitHub IPv6 addresses from the docs
- **CNAME** for `www` → `withkingsmen.com` (so www redirects to apex)

> After DNS changes, propagation can take a bit. Once active, GitHub will issue HTTPS automatically.

## Content migration notes
Squarespace exports a WordPress‑flavored XML with limited content. Copy/paste design elements and specialty pages manually. Rebuild forms (use a mailto link or a service like Formspree/Google Forms). Download any images you want to keep and place them under `assets/`.

---

Happy shipping.
