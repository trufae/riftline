import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, NoColorSpace, SRGBColorSpace, Texture, TextureLoader } from 'three'
import { chaletRoof, clayTiles } from '../src/architecture.js'
import { bake } from '../src/mesh.js'

test('both chalet slopes share one tile batch with the height map running uphill', (t) => {
  t.mock.method(TextureLoader.prototype, 'load', (url) => {
    const map = new Texture()
    map.name = url
    return map
  })
  const roof = new Group()
  const tiles = clayTiles()
  assert.equal(tiles.map.colorSpace, SRGBColorSpace)
  assert.equal(tiles.bumpMap.colorSpace, NoColorSpace)
  assert.match(tiles.bumpMap.name, /clay_roof_tiles_disp/)
  chaletRoof(roof, tiles, 3.65, 0x442f29)
  bake(roof, true)
  const faces = roof.children.filter((piece) => piece.material === tiles)
  assert.equal(faces.length, 1)
  assert.ok(faces[0].castShadow && faces[0].receiveShadow)
  const { position, normal, uv } = faces[0].geometry.attributes
  assert.equal(position.count, 8)
  const eaves = new Set()
  for (let i = 0; i < position.count; i++) {
    assert.ok(normal.getY(i) > 0.8)
    if (uv.getY(i) > 1) assert.ok(Math.abs(position.getX(i)) < 0.1)
    else {
      assert.ok(Math.abs(position.getX(i)) > 4)
      eaves.add(Math.sign(position.getX(i)))
    }
  }
  assert.equal(eaves.size, 2)
})
