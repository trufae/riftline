// Arcade grip coefficients. The current surface blends between the dry,
// wet, snow and ice values, including when a dynamic storm rolls in.
export const tires = [
  {
    name: 'Road',
    dry: 1.56,
    wet: 1.16,
    snow: 0.7,
    ice: 0.36,
    loss: 0,
    hint: 'Fastest on dry pavement. Low grip on ice.',
  },
  {
    name: 'Wet',
    dry: 1.39,
    wet: 1.45,
    snow: 0.77,
    ice: 0.4,
    loss: 0.008,
    hint: 'Best in rain. Slower on dry straights.',
  },
  {
    name: 'Winter',
    dry: 1.27,
    wet: 1.18,
    snow: 1.28,
    ice: 0.82,
    loss: 0.016,
    hint: 'Best on snow. Extra drag on clear roads.',
  },
  {
    name: 'Studded',
    dry: 1.07,
    wet: 1.02,
    snow: 1.13,
    ice: 1.1,
    loss: 0.025,
    hint: 'Best on ice. Slowest on clear roads.',
  },
]

export function tireGrip(tire, wet, snow, ice) {
  // Melting snow contributes to the visual wetness, not a second rain penalty.
  const rain = Math.max(0, wet - 0.6 * snow)
  const pavement = tire.dry + rain * (tire.wet - tire.dry)
  const surface = pavement + snow * (tire.snow - pavement)
  return surface + ice * (tire.ice - surface)
}

// Deformation of soft tread blocks costs more energy as wheel speed rises.
// Studs and snow tread bite into a frozen surface instead of scrubbing on it.
export function treadLoss(tire, speed, wet, snow, ice) {
  const exposed = (1 - snow) * (1 - ice) * (tire.name === 'Wet' ? 1 - wet : 1)
  return tire.loss * exposed * (1 + (speed / 24) ** 2)
}

// Spring frequency in radians/s, damping ratio, usable wheel travel in metres.
// Matched front/rear presets avoid a separate setup screen for each axle.
export const suspensions = [
  {
    name: 'Soft',
    rate: 10,
    damping: 0.46,
    travel: 0.104,
    lean: 0.005,
    rough: 0.07,
    hint: 'More roll and travel. Best grip on rough ground.',
  },
  {
    name: 'Balanced',
    rate: 14,
    damping: 0.63,
    travel: 0.078,
    lean: 0.003,
    rough: 0,
    hint: 'Moderate roll and rebound for mixed surfaces.',
  },
  {
    name: 'Firm',
    rate: 20,
    damping: 0.77,
    travel: 0.051,
    lean: 0.00155,
    rough: -0.11,
    hint: 'Flatter turns. Less grip on bumps and hard landings.',
  },
]

export const setupChoices = { tires, suspension: suspensions }
export const surfaces = { dry: 'Dry', wet: 'Rain', snow: 'Snow', ice: 'Ice' }

export function suggestedTires({ wet, snow, ice }) {
  return tires.reduce((best, t) => (tireGrip(t, wet, snow, ice) > tireGrip(best, wet, snow, ice) ? t : best))
}
