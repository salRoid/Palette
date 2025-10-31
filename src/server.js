import express from 'express'
import cors from 'cors'
import multer from 'multer'
import Vibrant from 'node-vibrant'
import axios from 'axios'

const app = express()
const port = process.env.PORT || 4000

app.use(cors())
app.use(express.json({ limit: '2mb' }))
app.use(express.static('public'))

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) cb(null, true)
    else cb(new Error('Only image files are allowed'))
  },
})

function swatchToJson(s) {
  if (!s) return null
  return {
    hex: s.getHex(),
    rgb: s.getRgb(),
    population: s.getPopulation(),
    titleTextColor: s.getTitleTextColor(),
    bodyTextColor: s.getBodyTextColor(),
  }
}

function computeDominant(palette) {
  let dominant = null
  let name = null
  for (const [key, sw] of Object.entries(palette)) {
    if (!sw) continue
    if (!dominant || sw.getPopulation() > dominant.getPopulation()) {
      dominant = sw
      name = key
    }
  }
  if (!dominant) return null
  return {
    name,
    hex: dominant.getHex(),
    rgb: dominant.getRgb(),
    population: dominant.getPopulation(),
    titleTextColor: dominant.getTitleTextColor(),
    bodyTextColor: dominant.getBodyTextColor(),
  }
}

async function extractFromBuffer(buf) {
  const palette = await Vibrant.from(buf).getPalette()
  return {
    dominant: computeDominant(palette),
    palette: {
      Vibrant: swatchToJson(palette.Vibrant),
      Muted: swatchToJson(palette.Muted),
      DarkVibrant: swatchToJson(palette.DarkVibrant),
      DarkMuted: swatchToJson(palette.DarkMuted),
      LightVibrant: swatchToJson(palette.LightVibrant),
      LightMuted: swatchToJson(palette.LightMuted),
    },
  }
}

app.get('/health', (req, res) => {
  res.json({ ok: true })
})

app.post('/analyze', upload.single('image'), async (req, res) => {
  try {
    const imageUrl = (req.body && req.body.imageUrl) || req.query.imageUrl
    if (!req.file && !imageUrl) return res.status(400).json({ error: 'Provide an image file under field "image" or an "imageUrl"' })

    let buffer
    let source

    if (req.file && req.file.buffer) {
      buffer = req.file.buffer
      source = 'upload'
    } else if (imageUrl) {
      const response = await axios.get(imageUrl, { responseType: 'arraybuffer', timeout: 15000, maxContentLength: 15 * 1024 * 1024 })
      const contentType = response.headers['content-type']
      if (!contentType || !contentType.startsWith('image/')) return res.status(415).json({ error: 'URL does not point to an image' })
      buffer = Buffer.from(response.data)
      source = 'url'
    }

    const result = await extractFromBuffer(buffer)
    if (!result.dominant) return res.status(422).json({ error: 'Could not extract colors from image' })

    res.json({ source, ...result })
  } catch (err) {
    if (err.message && err.message.includes('Only image files are allowed')) return res.status(415).json({ error: err.message })
    if (err.code === 'ERR_BAD_REQUEST') return res.status(400).json({ error: 'Invalid image URL' })
    res.status(500).json({ error: 'Internal server error' })
  }
})

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`)
})
