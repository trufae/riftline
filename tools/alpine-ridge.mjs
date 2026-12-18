// Rebuild the mountain silhouette from the 4096 x 2048 Alps Field panorama.
// Run from the repo root with Node and ImageMagick. No image processing at runtime.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const pixels = execFileSync('magick', ['public/assets/alps_field.jpg', '-depth', '8', 'rgb:-'], {
  maxBuffer: 26 * 1024 * 1024,
})
const width = 4096
if (pixels.length !== width * 2048 * 3) throw new Error('Expected the 4K panorama')
const edge = []
for (let x = 0; x < width; x++) {
  // Look below the cirrus. Around the original sun even the shadowed
  // mountains are pale. The snowfields on the far right lose the sky's blue.
  const backlit = x > 2180 && x < 2640
  let y = x < 1420 || x > 3430 ? 749 : 683
  for (; y < 1010; y++) {
    const i = (y * width + x) * 3
    if (pixels[i + 1] < (backlit ? 190 : 138)) break
    if (x > 3030 && x < 3250 && y > 881 && pixels[i + 2] - pixels[i] < 28) break
  }
  edge.push(y)
}

// Reject isolated JPEG pixels and set the contour just inside the rock.
const ridge = edge.map((_, x) => {
  const samples = [-2, -1, 0, 1, 2].map((dx) => edge[(x + dx + width) % width])
  return samples.sort((a, b) => a - b)[2] + 2
})
ridge.push(ridge[0])
// Subdivide until the polyline follows the edge within 1.5 pixels. Bound
// angular spacing too, so long level spans still wrap around the valley.
const points = []
function trace(a, b) {
  let worst = 1.5,
    split = b - a > 32 ? Math.floor((a + b) / 2) : 0
  for (let x = a + 1; x < b; x++) {
    const error = Math.abs(ridge[x] - (ridge[a] + ((ridge[b] - ridge[a]) * (x - a)) / (b - a)))
    if (error > worst) {
      worst = error
      split = x
    }
  }
  if (split) {
    trace(a, split)
    trace(split, b)
  } else points.push([a, ridge[a]])
}
trace(0, width)
points.push([width, ridge[0]])
writeFileSync('src/alpine-ridge.json', JSON.stringify(points) + '\n')
