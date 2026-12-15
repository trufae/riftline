import * as T from 'three'
import { group, plane } from './mesh.js'

// Write transparent black to the XR compositor only where the aperture
// passes the depth test. The wheel, instruments and shifter remain in front.
export function passthrough(eye) {
  const windows = group(eye)
  const clear = new T.MeshBasicMaterial({
    color: 0,
    opacity: 0,
    transparent: true,
    blending: T.NoBlending,
    side: T.DoubleSide,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  })
  for (const side of [-1, 1]) {
    const pane = plane(windows, clear, 0.346 + side * 0.782, 0.05, 0.058, 0.69, 0.43)
    pane.rotation.y = Math.PI / 2
    pane.renderOrder = 6
  }
  const lap = plane(windows, clear, -0.081, -0.474, -0.17, 0.632, 1.14)
  lap.rotation.x = -Math.PI / 2
  lap.renderOrder = 6
  windows.visible = false
  return (room, body) => {
    windows.visible = room
    lap.visible = room && body
  }
}
