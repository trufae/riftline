import * as T from 'three'
import { geometry, texture } from './mesh.js'
import { random } from './track.js'

// Cut individual sprigs out of folded boughs, never the whole tree.
// The left quarter of the atlas holds bark and a solid inner-canopy strip.
function needles() {
  const rand = random(4481)
  const map = texture(384, 256, (ctx) => {
    ctx.fillStyle = '#b8b8b8'
    ctx.fillRect(0, 0, 120, 256)
    for (let i = 0; i < 1180; i++) {
      const x = rand() * 120,
        y = rand() * 256
      ctx.fillStyle = rand() < 0.52 ? '#ffffff66' : '#352f2899'
      ctx.fillRect(x, y, rand() * 2.2, 2 + rand() * 16)
    }
    ctx.translate(128, 0)
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, 9, 256)
    const stroke = (x, y, u, v, width, value) => {
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(u, v)
      ctx.strokeStyle = 'rgb(' + [value, value, value].join(',') + ')'
      ctx.lineWidth = width
      ctx.stroke()
    }
    ctx.lineCap = 'round'
    stroke(132, 256, 132, 4, 8, 212)
    for (let i = 0; i < 60; i++) {
      const y = 260 - i * 4,
        side = i % 2 ? 1 : -1
      const length = (22 + Math.min(1, y / 140) * 82) * (0.55 + rand() * 0.45)
      const dx = side * length,
        dy = -length * (0.31 + rand() * 0.41)
      const tint = 174 + rand() * 67
      stroke(132, y, 132 + dx, y + dy, 4.2, tint)
      for (let j = 0; j < 25; j++) {
        const f = j / 25,
          x = 132 + dx * f,
          h = y + dy * f
        const reach = (0.46 + rand() * 0.5) * (1 - f * 0.41)
        stroke(
          x,
          h,
          x + side * reach * (6 + rand() * 19),
          h + reach * (j % 2 ? 12 : -24),
          1.2 + rand() * 3,
          Math.min(255, tint + rand() * 30),
        )
      }
    }
  })
  return map
}

function pine(detailed) {
  const rng = random(847),
    pos = [],
    uv = [],
    colors = [],
    index = [],
    frost = []
  const green = new T.Color(0x3d6640),
    bark = new T.Color(0x825c40)
  function vertex(x, y, z, c, value, snow, u = 0.344, v = 0.45) {
    pos.push(x, y, z)
    colors.push(c.r * value, c.g * value, c.b * value)
    uv.push(u, v)
    frost.push(snow)
    return frost.length - 1
  }
  function quad(a, b, c, d) {
    index.push(a, c, b, b, c, d)
  }
  const steps = detailed ? 11 : 7
  function tier(bottom, top, r0, r1, wood = false) {
    const c = wood ? bark : green
    const base = frost.length
    const angle = rng() * 6.28
    for (let j = 0; j < steps; j++) {
      const a = angle + (j * Math.PI * 2) / steps
      const r = r0 * (wood ? 1 : 0.61 + 0.51 * rng())
      const shade = 0.61 + 0.37 * rng()
      const u = wood ? 0.016 + (0.275 * j) / steps : undefined
      vertex(
        r * Math.cos(a),
        bottom + (wood ? 0 : rng() * 0.044),
        r * Math.sin(a),
        c,
        shade * (wood ? 1 : 0.67),
        wood ? 0 : 0.17,
        u,
        0.003,
      )
      vertex(r1 * Math.cos(a), top, r1 * Math.sin(a), c, shade * (wood ? 0.65 : 1), wood ? 0 : 0.7, u, 0.997)
      const k = base + 2 * j
      const next = base + 2 * ((j + 1) % steps)
      index.push(k, k + 1, next)
      if (r1) index.push(next, k + 1, next + 1)
    }
  }
  tier(-0.04, 1, 0.019, 0.001, true)
  const layers = detailed ? 13 : 11
  for (let i = 0; i < layers; i++) {
    const t = i / layers,
      h = 0.158 + 0.822 * t,
      r = 0.196 * (1 - t) ** 0.78
    tier(h + (detailed ? 0.029 : -0.042), Math.min(1, h + 0.197), r * (detailed ? 0.375 : 0.961), 0)
    if (!detailed) continue
    for (let j = 0; j < 7; j++) {
      const a = i * 2.39 + j * 0.898 + rng() * 0.45,
        cos = Math.cos(a),
        sin = Math.sin(a)
      const length = r * (0.69 + rng() * 0.46),
        fall = length * (0.26 + rng() * 0.49)
      const y = h + (0.063 + rng() * 0.093) * (1 - 0.54 * t)
      const shade = 0.59 + rng() * 0.69 + t * 0.37
      const base = frost.length
      // Fold the wing down from the branch spine, then turn the tips up.
      for (let k = 0; k < 3; k++) {
        const u = k / 2,
          reach = length * u
        const bend = fall * (1 - (1 - u) ** 2) - length * u ** 5 * 0.083
        for (let l = -1; l <= 1; l++) {
          const span = l * length * [0.123, 0.505, 0.193][k]
          const lift = Math.abs(span) * (0.51 + rng() * 0.28)
          vertex(
            cos * reach - sin * span,
            y - bend - lift,
            sin * reach + cos * span,
            green,
            shade * (0.43 + 0.75 * u) * (l ? 0.84 : 1.04),
            (0.45 + u * 0.38) * (l ? 0.78 : 1.21),
            0.674 + l * 0.31,
            u,
          )
        }
      }
      for (let k = 0; k < 2; k++)
        for (let l = 0; l < 2; l++) {
          const n = base + k * 3 + l
          quad(n, n + 1, n + 3, n + 4)
        }
    }
  }
  const geo = geometry(pos, uv, index, colors)
  geo.setAttribute('frost', new T.Float32BufferAttribute(frost, 1))
  return geo
}

export function conifers() {
  const near = pine(true),
    far = pine(false)
  const snow = { value: 0 }
  const atlas = needles()
  const material = new T.MeshLambertMaterial({
    map: atlas,
    bumpMap: atlas,
    bumpScale: 0.48,
    alphaTest: 0.39,
    side: T.DoubleSide,
    vertexColors: true,
  })
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
  const crown = `#include <begin_vertex>
      #ifdef USE_INSTANCING
        // Vary crown spread and trunk lean without a separate mesh per tree.
        vec2 variation=fract(instanceMatrix[3].xz*vec2(.673,.376))-.5;
        transformed.xz*=1.+variation.x*(position.y-.5)*1.25;
        transformed.xz+=variation*position.y*position.y*.079;
      #endif`
  depth.onBeforeCompile = (shader) => {
    // Broaden the boughs in the depth pass to keep dappled shade legible
    // through the shadow filter. Leave the base of each trunk anchored.
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      crown + '\n transformed.xz *= 1. + .24 * smoothstep(.02,.12,length(position.xz));',
    )
  }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.snow = snow
    shader.vertexShader =
      'attribute float frost; varying float coating;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', crown + '\n coating=frost;')
    shader.fragmentShader =
      'uniform float snow; varying float coating;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.69,.81,.89)*texture2D(map,vMapUv).rgb,smoothstep(.06,.94,coating*snow));',
      )
  }
  const batch = [],
    stands = []
  const last = new T.Vector3(Infinity, Infinity, Infinity)
  let detailRadius = 0
  const temp = new T.Object3D()
  return {
    plant(parent, rng, height) {
      // A world-space vertical axis keeps the trunks upright on banked turns.
      parent.getWorldPosition(temp.position)
      const width = height * (0.73 + rng() * 0.53)
      temp.scale.set(width, height, width)
      temp.rotation.set(0, rng() * Math.PI * 2, 0)
      temp.updateMatrix()
      batch.push(temp.matrix.clone())
    },
    flush(part) {
      if (!batch.length) return
      const trees = new T.InstancedMesh(far, material, batch.length)
      trees.castShadow = trees.receiveShadow = true
      trees.customDepthMaterial = depth
      const rng = random(batch.length * 137)
      batch.forEach((m, i) => {
        trees.setMatrixAt(i, m)
        trees.setColorAt(
          i,
          new T.Color().setRGB(0.74 + rng() * 0.34, 0.77 + rng() * 0.35, 0.7 + rng() * 0.44),
        )
      })
      const close = new T.InstancedMesh(near, material, batch.length)
      close.castShadow = close.receiveShadow = true
      close.customDepthMaterial = depth
      close.instanceColor = trees.instanceColor.clone()
      close.count = 0
      close.visible = false
      part.add(trees, close)
      stands.push({
        trees,
        close,
        matrices: trees.instanceMatrix.array.slice(),
        colors: trees.instanceColor.array.slice(),
      })
      batch.length = 0
    },
    falling(parent, height) {
      const tree = new T.Mesh(near, material)
      tree.castShadow = tree.receiveShadow = true
      tree.customDepthMaterial = depth
      tree.scale.setScalar(height)
      tree.position.y = 0
      parent.add(tree)
    },
    update(center, amount, reduced = false) {
      snow.value = amount
      const radius = reduced ? 26 : 68
      if (detailRadius === radius && last.distanceToSquared(center) < 25) return
      detailRadius = radius
      last.copy(center)
      // One close trunk used to promote an entire 112 m stand to full
      // detail. Partition matrices only when the viewer has moved 5 m.
      for (const { trees, close, matrices, colors } of stands) {
        if (!trees.parent.visible) continue
        let changed = false,
          nearCount = 0,
          farCount = 0
        for (let i = 0, j = 0; i < matrices.length; i += 16, j += 3) {
          const dx = matrices[i + 12] - center.x,
            dz = matrices[i + 14] - center.z
          const detailed = dx * dx + dz * dz < radius * radius
          const part = detailed ? close : trees
          const index = detailed ? nearCount++ : farCount++
          const dest = part.instanceMatrix.array
          if (
            dest[index * 16] === matrices[i] &&
            dest[index * 16 + 12] === matrices[i + 12] &&
            dest[index * 16 + 14] === matrices[i + 14]
          )
            continue
          dest.set(matrices.subarray(i, i + 16), index * 16)
          part.instanceColor.array.set(colors.subarray(j, j + 3), index * 3)
          changed = true
        }
        if (!changed && close.count === nearCount) continue
        close.count = nearCount
        trees.count = farCount
        for (const part of [close, trees]) {
          part.visible = part.count > 0
          if (!part.visible) continue
          part.instanceMatrix.needsUpdate = part.instanceColor.needsUpdate = true
          part.computeBoundingSphere()
        }
      }
    },
    capture(active) {
      for (const { close } of stands) close.geometry = active ? far : near
    },
    dispose() {
      near.dispose()
      far.dispose()
      material.map.dispose()
      material.dispose()
      depth.dispose()
    },
  }
}
