# Product viewer demo

A small, phone-friendly 3D product page for a fictional furniture atelier, **Alder & Hale**. It shows one piece — the Linnea side table — in four wood finishes, with a live price and option label. Built as a plain static site with three.js. No framework.

This is a demo catalog. The brand, product name, and prices are made up. Nothing is for sale, and the Add to bag button does not place an order or send data anywhere.

## Run locally

Serve the folder over HTTP (modules will not load from `file://`):

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080

## What’s in the viewer

- Orbit rotate and pinch/scroll zoom, with damping and a clamped range. Panning is off so the table stays framed.
- Four finishes: White Oak, Walnut, Smoked Oak, and Ebonized Oak. Each one rebuilds a physically based wood material from the model’s grain maps (straight grain kept from the source albedo; color is remapped, not faked with a flat tint alone).
- The headline price line updates immediately, for example `Walnut — $1,140`.
- Rendering is on demand (and while the camera is still damping). Pixel ratio is capped at 2.

Assets and licenses are listed in [LICENSES.md](LICENSES.md). All third-party files used here are CC0 or MIT and were checked on their source pages before use.
