// The camera stays fixed, with one shoe on either side of the center line.
// Learn the pixels that actually changed during each independent press.
export function pedalTemplate(rest, pressed, start, end) {
  const indices = [],
    weights = []
  let total = 0
  for (let i = start; i < end; i++) {
    const delta = pressed[i] - rest[i]
    if (Math.abs(delta) < 22) continue
    indices.push(i)
    weights.push(delta)
    total += delta * delta
  }
  if (indices.length < (end - start) * 0.012) return null
  return {
    total,
    read(sample) {
      let dot = 0,
        energy = 0
      for (let i = 0; i < indices.length; i++) {
        const index = indices[i],
          d = sample[index] - rest[index]
        dot += d * weights[i]
        energy += d * d
      }
      const value = dot / total
      // Reject a shifted camera, occlusion or a missing foot.
      if (energy / total - value * value > 0.42 || value > 1.55) return 0
      return Math.min(1, Math.max(0, (value - 0.16) / 0.68))
    },
  }
}
export function calibrateFeet(rest, right, left) {
  const n = rest.length / 2
  const templates = [right, left].map((p) => [
    pedalTemplate(rest, p, 0, n),
    pedalTemplate(rest, p, n, rest.length),
  ])
  const side = templates.map((pair) => ((pair[1]?.total ?? 0) > (pair[0]?.total ?? 0) ? 1 : 0))
  const gas = templates[0][side[0]],
    brake = templates[1][side[1]]
  if (side[0] === side[1] || !gas || !brake) return null
  return { gas, brake }
}
