# Pallatte API

A minimal Node.js API to extract dominant color and Android-like palette swatches (Vibrant, Muted, DarkVibrant, DarkMuted, LightVibrant, LightMuted) from an image.

## Quick start

1. Install dependencies

```bash
npm install
```

2. Run the server

```bash
npm start
```

Server will listen on http://localhost:4000 by default.

## Endpoints

- `GET /health` — health check
- `POST /analyze` — analyze an image and return dominant color and palette

### Request options

You can provide an image in one of two ways:

- File upload (multipart/form-data) with field name `image`
- Image URL via `imageUrl` (either form field or query param)

### Examples

- Analyze via file upload

```bash
curl -X POST http://localhost:4000/analyze \
  -F "image=@/path/to/image.jpg"
```

- Analyze via URL (query)

```bash
curl -X POST "http://localhost:4000/analyze?imageUrl=https://images.unsplash.com/photo-1503023345310-bd7c1de61c7d"
```

- Analyze via URL (JSON body)

```bash
curl -X POST http://localhost:4000/analyze \
  -H 'Content-Type: application/json' \
  -d '{"imageUrl":"https://images.unsplash.com/photo-1503023345310-bd7c1de61c7d"}'
```

### Response

```json
{
  "source": "upload | url",
  "dominant": {
    "name": "Vibrant | Muted | DarkVibrant | DarkMuted | LightVibrant | LightMuted",
    "hex": "#AABBCC",
    "rgb": [170, 187, 204],
    "population": 1234,
    "titleTextColor": "#000000",
    "bodyTextColor": "#111111"
  },
  "palette": {
    "Vibrant": { "hex": "#...", "rgb": [..], "population": 0, "titleTextColor": "#...", "bodyTextColor": "#..." },
    "Muted": { ... },
    "DarkVibrant": { ... },
    "DarkMuted": { ... },
    "LightVibrant": { ... },
    "LightMuted": { ... }
  }
}
```

### Errors

- `400` — missing inputs or invalid URL
- `415` — non-image content type
- `422` — unable to extract colors
- `500` — server error

## Configuration

- `PORT` env var can override the default port (4000).
- Max upload size: 10MB.
- Remote image fetch timeout: 15s; max content length: 15MB.

## Notes

- Palette swatches follow Android's Palette naming: Vibrant, Muted, DarkVibrant, DarkMuted, LightVibrant, LightMuted.
- Fields `titleTextColor` and `bodyTextColor` provide readable foreground colors for UI overlays.

## Browser-only usage (standalone JS)

You can use Pallatte entirely in the browser without the Node server via a UMD script that extracts dominant color and a palette and computes WCAG-friendly text colors.

### Include

```html
<script src="/js/pallatte.js"></script>
```

This script is self-contained and does not rely on any third-party libraries.

### Usage

```html
<img id="photo" src="your-image.jpg" crossorigin="anonymous" />
<script>
  const img = document.getElementById('photo');
  img.addEventListener('load', () => {
    Pallatte.analyzeImage(img, { paletteSize: 6, minContrast: 7 }).then((res) => {
      console.log(res.dominant.hex, res.dominant.titleTextColor, res.dominant.bodyTextColor);
      console.log(res.palette);
    });
  });
</script>
```

If using a remote image, ensure the origin permits CORS and set `crossorigin="anonymous"` on the image.

### API

`Pallatte.analyzeImage(imgEl, options)` returns a Promise resolving to:

```js
{
  dominant: {
    hex: string,
    rgb: [r,g,b],
    titleTextColor: string,
    bodyTextColor: string,
    crTitle: number,
    crBody: number,
  },
  palette: Array<{ hex: string, rgb: [r,g,b] }>,
  utils: { rgbToHex, hexToRgb, contrastRatio }
}
```

Options:

- `paletteSize` number (default 6)
- `minContrast` number (default 0). Set to `7` to enforce AAA by switching both title/body to the best of black/white if either falls below the threshold.
- `titleTextColor` string to force a specific title color (optional)
- `bodyTextColor` string to force a specific body color (optional)

## UI mode toggle

The demo page includes a Mode selector to switch between:

- Server — calls the `/analyze` API.
- Browser — uses the UMD library directly in the client.

The toggle is rendered near the top of the page and defaults to Server mode.
