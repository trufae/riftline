import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, MeshLambertMaterial, NoColorSpace, SRGBColorSpace, Texture, TextureLoader } from 'three'
import { chaletRoof, clayTiles, facadeBlock } from '../src/architecture.js'
import { bake, box, rod, V } from '../src/mesh.js'
import { harborGlass } from '../src/harbor-windows.js'
import { casement, chaletGlass } from '../src/chalet.js'
import { roadside } from '../src/roadside.js'
import { grain, roughWood } from '../src/scenery.js'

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

test('Harbor windows keep whole bays and room dimensions on all four walls after batching', () => {
  for (const paired of [false, true]) {
    const root = new Group()
    const glass = harborGlass(new Texture(), paired)
    const [columns, rows] = paired ? [8, 16] : [16, 12]
    const height = facadeBlock(root, glass, true, () => 0.4, 17.8, 33, 11.6, 0)
    assert.equal(height, 3.3)
    facadeBlock(root, glass, true, () => 0.65, 15, 23, 8, 0)
    bake(root)
    assert.equal(root.children.length, 1)
    const { baySize, uv } = root.children[0].geometry.attributes
    assert.equal(baySize.count, 48)
    for (const j of [0, 4, 16, 20]) {
      const across = Math.abs(uv.getX(j) - uv.getX(j + 1)) * columns
      const up = Math.abs(uv.getY(j) - uv.getY(j + 2)) * rows
      assert.ok(Math.abs(across - Math.round(across)) < 1e-5)
      assert.ok(Math.abs(across * baySize.getX(j) - (j < 8 ? 11.6 : 17.8)) < 1e-5)
      assert.ok(Math.abs(up * baySize.getY(j) - 33) < 1e-5)
    }
  }
})

test('Harbor shop glass breaks away from its displays and resets on the next visit', () => {
  const b = { type: 'building', s: 5, side: 1, half: 3.25 }
  const track = { id: 1, seed: 2, length: 300, bays: [b], surface: () => ({ x: 0, y: 0, z: 0, h: 0 }) }
  const wall = new MeshLambertMaterial()
  const builder = roadside(new Group(), track, { windows: harborGlass(new Texture()), wall, signs: [wall] })
  builder.next()
  const shops = builder.next().value
  const { g, front } = shops.objects[0]
  assert.equal(front.children.filter((piece) => piece.material.transparent).length, 1)
  b.broken = true
  shops.update(5, 1, { hits: [] }, true)
  assert.ok(g.visible && !front.visible)
  shops.update(5, 2, null, true)
  assert.ok(front.visible)
})

test('chalet panes keep the four room images separate when baked into one draw', (t) => {
  t.mock.method(TextureLoader.prototype, 'load', () => new Texture())
  const glass = chaletGlass({ material: { uniforms: {} } })
  const wall = new Group()
  for (let tile = 0; tile < 4; tile++) casement(wall, glass, tile * 3, 0, tile)
  bake(wall)
  const panes = wall.children.filter((m) => m.material === glass)
  assert.equal(panes.length, 1)
  const uv = panes[0].geometry.attributes.uv
  assert.equal(uv.count, 16)
  for (let i = 0; i < uv.count; i++) {
    assert.equal(Math.floor(uv.getY(i) * 2) * 2 + Math.floor(uv.getX(i) * 2), Math.floor(i / 4))
  }
})

test('wood normal and colour maps run along the rails without mutating other box UVs', (t) => {
  t.mock.method(TextureLoader.prototype, 'load', () => new Texture())
  const wood = roughWood()
  assert.equal(wood.map.colorSpace, SRGBColorSpace)
  assert.equal(wood.normalMap.colorSpace, NoColorSpace)
  const root = new Group()
  const ref = box(null, wood, 0, 0, 0, 1, 1, 1).geometry.attributes.uv
  const original = ref.array.slice()
  grain(box(root, wood, 0, 0, 0, 0.19, 1.2, 0.19), 0.25, 1.07, 0.36)
  const rail = grain(rod(root, wood, V(), V(4, 0, 0), 0.086), 1, 2.44, 0.53)
  assert.deepEqual(ref.array, original)
  const v = rail.geometry.attributes.uv
  assert.ok(Math.abs(v.getY(0) - v.getY(9)) > 2)
  bake(root, true)
  assert.equal(root.children.length, 1)
  assert.ok(root.children[0].castShadow)
})
