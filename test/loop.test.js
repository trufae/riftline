import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, Raycaster, Vector3 } from 'three'
import { Track, courses } from '../src/track.js'
import { loopDeck } from '../src/festival.js'

for (const [id, course] of courses.entries()) {
  if (!course.stunt) continue
  test(course.name + ' has a continuous, outward-facing underside around the loop', () => {
    const track = new Track(id)
    const deck = new Mesh(loopDeck(track))
    const { start, end } = track.loop
    for (let s = start; s < end; s += 1.25) {
      for (const x of [-track.width + 0.1, 0, track.width - 0.1]) {
        const p = track.surface(s, x, -2)
        const up = new Vector3(0, 1, 0).applyQuaternion(p.q)
        const ray = new Raycaster(new Vector3(p.x, p.y, p.z), up, 0, 2)
        const [hit] = ray.intersectObject(deck)
        assert.ok(hit && Math.abs(hit.distance - 1.43) < 0.05, 'missing underside at ' + [s, x])
      }
    }
  })
}
