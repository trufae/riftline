// One full turn either side. Keep the centre ratio through ordinary bends,
// then progressively spread the remaining steering over the outer turns.
export const WHEEL_LOCK = 2 * Math.PI
const slack = 0.018,
  ratio = 1.34,
  knee = 0.52
const curve = 1 / (1 - knee) - 1 / ((WHEEL_LOCK - slack) / ratio - knee)
export function wheelSteer(angle) {
  const x = Math.max(0, Math.abs(angle) - slack) / ratio
  const extra = Math.max(0, x - knee)
  return Math.sign(angle) * Math.min(1, Math.min(x, knee) + extra / (1 + curve * extra))
}
// Inverse for the thumbstick and keyboard. Tracked hands drive the rim directly.
export function wheelAngle(steer) {
  const x = Math.min(1, Math.abs(steer))
  const extra = Math.max(0, x - knee)
  const travel = ratio * (Math.min(x, knee) + extra / (1 - curve * extra))
  return Math.sign(steer) * (travel + slack * Math.min(1, x / 0.02))
}

// Add the signed stick positions before applying the steering curve. Keep
// fine control around centre. From one full stick to two, each additional
// half stick winds the wheel another quarter turn.
const halfLock = wheelSteer(WHEEL_LOCK / 2)
export function stickSteer(sum) {
  if (Math.abs(sum) <= 1) return sum * (0.84 + 0.16 * sum ** 2) * halfLock
  return wheelSteer((sum * WHEEL_LOCK) / 2)
}
