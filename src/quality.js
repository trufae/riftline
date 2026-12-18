// Collect materials once when the circuit is built. Keep colour, cutouts,
// signs and window interiors in both modes. Relief and roughness maps are
// optional layers and can be restored without reloading any assets.
export function textureDetail(root, soil) {
  const materials = new Map()
  root.traverse(({ material }) => {
    if (!material || materials.has(material)) return
    const { bumpMap, normalMap, roughnessMap } = material
    if (bumpMap || normalMap || roughnessMap) materials.set(material, { bumpMap, normalMap, roughnessMap })
  })
  let last = false
  return (reduced) => {
    if (reduced === last) return
    last = reduced
    for (const [material, maps] of materials) {
      for (const key of Object.keys(maps)) {
        if (!maps[key]) continue
        // Soil can change from earth to snow while relief is off.
        material[key] = reduced ? null : material === soil && key === 'bumpMap' ? soil.map : maps[key]
      }
      material.needsUpdate = true
    }
  }
}
