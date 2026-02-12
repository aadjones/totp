# TOTP Authenticator — Generative Art Edition

A fake authenticator app where each TOTP entry is paired with a unique generative art system. The 6-digit codes are generated from a seeded PRNG (not real TOTP), and each code seeds a deterministic visual that changes every 30 seconds.

## Systems

Each system bundles an identity, color palette, and generative renderer:

- **Dept. of Clouds** — Perlin noise flow field (blue)
- **Nat'l Pixel Authority** — Elliptical mandala (orange/red)
- **Bureau of Echoes** — Wave interference pattern (green)
- **Form 27-B/6** — Cellular grid (magenta)
- **AutoCat** — Procedural abstract cats (amber)

## Layouts

Two layout modes, togglable via a hidden debug panel:

- **Phone + Art** — Authenticator phone mockup on the left, generative art cards on the right
- **2×2 Grid** — Four cards in a grid, each with art hero, countdown overlay, and caption

Press **\`** (backtick) to open the debug panel. From there you can switch layouts and assign different systems to each slot.

## Running

Open `index.html` in a browser, or serve locally:

```
python3 -m http.server 8000
```

Built with [p5.js](https://p5js.org/). No build step, no dependencies beyond the CDN script tag.

## License

MIT
