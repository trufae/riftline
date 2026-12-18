import * as T from 'three'
import { V, mesh, plane, picture, texture } from './mesh.js'
import { TouchPlane } from './touch.js'
import { fleet } from './fleet.js'
import { setupChoices, suggestedTires, surfaces, tires } from './setup.js'
import { SEAT_MIN, SEAT_MAX } from './controls.js'
import { clamp } from './track.js'
import { displayChoices, dimensions } from './display.js'

const el = (id) => document.getElementById(id)
const accent = '#ff682c',
  pale = '#f6f7fa',
  muted = '#b8c5d5'
const modes = ['Web', 'VR', 'XR']
const pages = ['Race', 'Settings', 'Driver', 'Setup', 'Display']
const W = 1200,
  H = 864
const hit = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h

// Both panels share the same controls and settings as the browser garage.
// Geometry stays in seat space. No DOM overlay or head-locked UI is needed.
export function vrMenu(api) {
  const map = texture(W, H)
  map.generateMipmaps = false
  map.minFilter = T.LinearFilter
  const ctx = map.image.getContext('2d')
  const panel = plane(
    null,
    picture(map, { transparent: true, fog: false, depthWrite: false }),
    0,
    0,
    0,
    1,
    H / W,
  )
  panel.renderOrder = 8
  const touch = new TouchPlane()
  // With a laser, the visible dash follows the drag by default. The stored
  // number is always the driver's actual height, also used by the hip handle.
  let laserMovesDash = true
  try {
    laserMovesDash = localStorage.getItem('rl-seat-laser') !== 'eyes'
  } catch {}
  let zones = [],
    drag = null,
    controller = false,
    gripOnly = false,
    page = 0,
    mode = '',
    dirty = true,
    status = '',
    hovered = '',
    lock = 0
  const photos = fleet.map(({ photo }) => {
    if (!photo) return null
    const img = new Image()
    img.onload = () => {
      dirty = true
    }
    img.src = './assets/' + photo + '.jpg'
    return img
  })
  let width = 1
  const pointers = [0, 1].map(() => {
    const dot = mesh(
      panel,
      new T.CircleGeometry(0.012, 24),
      new T.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, fog: false }),
    )
    dot.renderOrder = 10
    dot.visible = false
    return { dot, down: true }
  })
  const matrix = new T.Matrix4(),
    laser = new T.Matrix4(),
    shift = new T.Matrix4(),
    ray = new T.Ray(),
    point = V()
  function show(next, parent) {
    if (next === mode) return
    drag = null
    mode = next
    panel.removeFromParent()
    if (!mode) return
    parent.add(panel)
    page = 0
    lock = 0.26
    hovered = ''
    dirty = true
    touch.reset()
    for (const p of pointers) {
      p.down = true
      p.dot.visible = false
    }
    const garage = mode === 'garage'
    // At low seat heights the driver's shoulder can hide the buttons.
    panel.material.depthTest = garage
    width = garage ? 0.84 : 0.4
    panel.scale.setScalar(width)
    positionPanel()
  }
  function positionPanel() {
    // Face the seated eye. Keep the cockpit panel over the passenger
    // cushion, behind the sightline to the right mirror during a head turn.
    const p = panel.position
    if (mode === 'garage') p.set(-0.13, -0.16, -0.84)
    else p.set(0.69, -0.28, 0.05)
    panel.rotation.set(Math.atan2(p.y, Math.hypot(p.x, p.z)), Math.atan2(-p.x, -p.z), 0, 'YXZ')
    const scale = p.length() / 0.57
    const lift = api.tracking.height / 100
    p.y += lift
    panel.updateMatrix()
    // Rays hit the visible surface. Project fingertips outward from the
    // seated eye so both menus can be touched at a reach of 57 cm.
    laser.makeRotationFromQuaternion(panel.quaternion).setPosition(p).invert()
    matrix.copy(laser).multiply(shift.makeScale(scale, scale, scale).setPosition(0, lift * (1 - scale), 0))
  }
  function rect(x, y, w, h, fill, border, r = 15) {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    ctx.fillStyle = fill
    ctx.fill()
    if (border) {
      ctx.strokeStyle = border
      ctx.lineWidth = 4
      ctx.stroke()
    }
  }
  function label(x, y, str, size = 30, color = pale, align = 'left', max = 1080, display = false) {
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.font = display
      ? 'italic 900 ' + size + 'px "Barlow Condensed",sans-serif'
      : '700 ' + size + 'px Barlow,sans-serif'
    ctx.fillStyle = color
    ctx.fillText(str, x, y, max)
  }
  function button(x, y, w, h, title, fn, active = false, size = 32) {
    const id = x + '-' + y
    const hot = hovered === id
    const ink = active === 'primary' ? '#171015' : !fn ? '#758394' : active ? '#ff8b57' : pale
    rect(
      x,
      y,
      w,
      h,
      active === 'primary' ? accent : active ? '#3b2927' : hot ? '#354861' : '#202e40',
      hot ? pale : active ? accent : '#344253',
    )
    label(x + w / 2, y + h / 2, title, size, ink, 'center', w - 26)
    if (fn) zones.push({ id, x, y, w, h, fn })
  }
  function step(x, y, w, title, value, fn, h = 92) {
    rect(x, y, w, h, '#162132')
    const b = h - 4
    button(x + 2, y + 2, b, b, '−', () => fn(-1), false, 46)
    button(x + w - b - 2, y + 2, b, b, '+', () => fn(1), false, 46)
    label(x + w / 2, y + h * 0.29, title.toUpperCase(), 24, muted, 'center', w - 2 * b - 18)
    label(x + w / 2, y + h * 0.68, value, 37, pale, 'center', w - 2 * b - 18)
  }
  function modeButtons(x, y, w, h) {
    const b = (w - 24) / 3
    modes.forEach((key, i) => {
      const on = key === api.mode()
      button(x + i * (b + 12), y, b, h, key, api.supports(key) ? () => api.switchMode(key) : null, on, 34)
    })
  }
  function seat(y, h) {
    const height = api.tracking.height
    const dash = drag?.dash ?? (controller && laserMovesDash)
    const top = y + 26,
      travel = h - 52
    const fromTop = dash ? height - SEAT_MIN : SEAT_MAX - height
    const knob = top + (travel * fromTop) / (SEAT_MAX - SEAT_MIN)
    const hot = drag || hovered === 'seat'
    rect(40, y, 356, h, '#162132', hot ? accent : '#344253')
    label(64, y + h * 0.27, 'SEAT HEIGHT', 27, muted)
    label(64, y + h * 0.51, (height > 0 ? '+' : '') + height + ' cm', 43)
    label(64, y + h * 0.77, dash ? 'Drag the dash' : 'Drag the seat', 25, muted)
    rect(313, top, 12, travel, '#42526a', null, 6)
    rect(313, knob, 12, top + travel - knob, accent, null, 6)
    rect(266, knob - 19, 106, 38, drag ? '#54f1b3' : accent, null, 12)
    rect(295, knob - 3, 48, 6, '#182233', null, 3)
    zones.push({ id: 'seat', x: 40, y, w: 356, h, top, travel })
    button(
      419,
      y,
      page ? 340 : 490,
      page ? 108 : 112,
      'Recenter seat',
      () => api.tracking.center(false),
      false,
      39,
    )
    if (page)
      button(780, y, 380, 108, laserMovesDash ? 'Laser moves dash' : 'Laser moves eyes', () => {
        laserMovesDash = !laserMovesDash
        try {
          localStorage.setItem('rl-seat-laser', laserMovesDash ? 'dash' : 'eyes')
        } catch {}
      })
    else
      button(
        921,
        y,
        239,
        112,
        'Display',
        () => {
          page = 4
        },
        false,
        38,
      )
  }
  function moveSlider(y) {
    // Measure up from the bottom in panel metres. Canvas Y runs down.
    const bottom = ((H / 2 - drag.zone.top - drag.zone.travel) * width) / W
    const fraction = clamp((y - bottom) / ((drag.zone.travel * width) / W), 0, 1)
    const steps = Math.round(fraction * (SEAT_MAX - SEAT_MIN))
    const height = drag.dash ? SEAT_MAX - steps : SEAT_MIN + steps
    if (height === api.tracking.height) return
    api.tracking.setHeight(height)
    positionPanel()
    dirty = true
  }
  function setupPage() {
    const { selected, choose } = api.setup
    const weather = api.setupWeather()
    const recommended = suggestedTires(weather)
    const row = (id, y) => {
      const options = setupChoices[id]
      const step = 1132 / options.length
      options.forEach((option, i) => {
        button(
          40 + i * step,
          y,
          step - 12,
          86,
          option.name,
          () => choose(id, option),
          selected[id] === option,
          36,
        )
      })
    }
    label(40, 246, 'TIRES', 29, muted)
    label(1160, 246, weather.label + ' · ' + recommended.name + ' recommended', 31, '#78ebc6', 'right')
    row('tires', 275)
    label(40, 397, selected.tires.hint, 31)
    Object.entries(surfaces).forEach(([surface, name], i) => {
      const x = 40 + 284 * i
      label(x, 458, name, 27, muted)
      rect(x + 85, 450, 176, 16, '#354451', null, 8)
      rect(x + 85, 450, (176 * selected.tires[surface]) / tires[0].dry, 16, '#70dcbb', null, 8)
    })
    label(40, 526, 'SUSPENSION', 29, muted)
    row('suspension', 552)
    label(40, 677, selected.suspension.hint, 31)
    label(40, 722, 'Saved for ' + fleet[api.selection()].name, 26, muted)
  }
  function displayPage() {
    const { selected, stats, native, rateStatus } = api.video
    function row(key, y, title, note, unit = '') {
      label(40, y, title, 30, muted)
      label(1160, y, note, 29, pale, 'right', 745)
      const options = displayChoices[key]
      const span = 1132 / options.length
      options.forEach((value, i) =>
        button(
          40 + i * span,
          y + 30,
          span - 12,
          78,
          key === 'resolution' && value !== 'Native'
            ? native ? dimensions(api.video.eyeSize(value)).replaceAll(' ', '') : value + ' px'
            : value + unit,
          () => api.setVideo(key, value),
          selected[key] === value,
          key === 'resolution' ? 29 : 36,
        ),
      )
    }
    row(
      'resolution',
      247,
      'PIXELS PER EYE',
      native ? 'Live · Native ' + dimensions(native) : 'Measuring eye size…',
    )
    row('refresh', 397, 'FRAME RATE TARGET', rateStatus || 'Limited by headset and scene complexity', ' fps')
    row('detail', 547, 'EDGE DETAIL', 'Full keeps the edges sharpest')
    rect(40, 671, 806, 70, '#142935')
    label(443, 706, stats || 'Measuring frame rate…', 29, '#78ebc6', 'center', 774)
    button(858, 671, 302, 70, 'Graphics  ›', () => { page = 5 }, false, 34)
  }
  function graphicsPage() {
    const { fps, budget, work, drivingFPS } = api.video
    button(40, 222, 326, 65, '‹  Resolution & Hz', () => { page = 4 }, false, 30)
    label(1160, 255, budget, 30, muted, 'right')
    const options = [
      ['lowScenery', 'Scenery', 'Reduced', 'High'],
      ['lowTextures', 'Textures', 'Simple', 'Full'],
      ['reflections', 'Moving reflections'],
      ['trace', 'Local reflection rays'],
      ['mirrors', 'Live mirrors'],
      ['distance', 'Distant scenery'],
      ['particles', 'Particles and confetti'],
      ['showFPS', 'Dashboard FPS'],
    ]
    options.forEach(([id, title, yes = 'On', no = 'Off'], i) => {
      const { checked, disabled } = el(id)
      const x = 40 + (i % 2) * 566, y = 304 + Math.floor(i / 2) * 75
      button(x, y, 554, 65, '', disabled ? null : () => api.toggleSetting(id))
      label(x + 21, y + 32, title, 30, disabled ? muted : pale)
      label(x + 530, y + 32, disabled ? 'Off' : checked ? yes : no, 30,
        disabled ? muted : checked ? '#78ebc6' : '#ff9966', 'right')
    })
    rect(40, 610, 1120, 131, '#142935')
    const current = fps ? fps + ' FPS   ·   ' + (1000 / fps).toFixed(1) + ' ms per frame' : 'Measuring frame rate…'
    label(600, 651, current + (drivingFPS ? '   ·   Driving ' + drivingFPS + ' FPS' : ''), 39, '#78ebc6', 'center')
    label(600, 705, work || 'Collecting render timings…', 29, pale, 'center')
  }
  function draw() {
    zones = []
    ctx.clearRect(0, 0, W, H)
    rect(3, 3, W - 6, H - 6, '#0c121dfc', '#485060', 33)
    const garage = mode === 'garage'
    label(
      40,
      66,
      garage ? 'RIFTLINE' : mode === 'ready' ? 'SEAT FIT' : mode === 'finish' ? 'FINISH' : 'PIT MENU',
      62,
      pale,
      'left',
      440,
      true,
    )
    modeButtons(609, 28, 551, 80)
    if (!garage && page === 0) {
      seat(151, 249)
      pages.slice(1, 4).forEach((title, i) => {
        button(
          419 + 251 * i,
          291,
          239,
          109,
          title,
          () => {
            page = i + 1
          },
          false,
          38,
        )
      })
      button(40, 434, 541, 94, 'Reset mirrors', api.resetMirrors, false, 36)
      button(
        604,
        434,
        556,
        94,
        api.mode() === 'XR' ? (api.real() ? 'Body · Room' : 'Body · Virtual') : 'XR for passthrough',
        api.mode() === 'XR'
          ? api.toggleBody
          : api.supports('XR')
            ? () => {
                if (!api.real()) api.toggleBody()
                api.switchMode('XR')
              }
            : null,
        api.real(),
        35,
      )
      button(40, 568, 276, 125, 'Garage', api.garage, false, 43)
      button(334, 568, 304, 125, 'Walk', api.walk, false, 45)
      button(
        656,
        568,
        504,
        125,
        mode === 'ready' ? 'Start' : mode === 'finish' ? 'Retry' : 'Resume',
        api.run,
        'primary',
        49,
      )
      label(
        600,
        750,
        gripOnly
          ? 'Pointing through a button · Hold grip to drag the mirror'
          : mode === 'finish'
            ? 'Select Retry to race again or Walk to explore'
            : mode === 'ready'
              ? 'Stand up to explore  ·  Select Start to race'
              : api.tracking.gestures.controller
                ? 'Aim at any mirror · Hold trigger or grip and drag'
                : el('stickThrottle').checked
                  ? 'Left hand on wheel · Right hand on stick'
                  : 'Point and pinch to select a button',
        38,
        pale,
        'center',
      )
      label(
        600,
        806,
        api.tracking.gestures.controller
          ? 'Walk   /   Left stick moves   ·   Right turns   ·   B returns to seat'
          : 'X recenters    /    B opens this menu',
        31,
        muted,
        'center',
      )
    } else {
      pages.forEach((title, i) =>
        button(
          40 + i * 226,
          129,
          216,
          75,
          !garage && i === 0 ? 'Pit menu' : title,
          () => {
            page = i
          },
          i === page || (page === 5 && i === 4),
          35,
        ),
      )
      if (page === 0) {
        const index = api.selection(),
          model = fleet[index],
          img = photos[index]
        rect(40, 228, 1120, 111, '#162132')
        button(42, 230, 121, 107, '‹', () => api.choose(index - 1), false, 62)
        button(1037, 230, 121, 107, '›', () => api.choose(index + 1), false, 62)
        const hasPhoto = img?.naturalWidth > 0
        if (hasPhoto) ctx.drawImage(img, 180, 232, 154, 103)
        const x = hasPhoto ? 356 : 196
        label(x, 264, model.name.toUpperCase(), 48, pale, 'left', 540, true)
        label(x, 310, model.engine + '   /   ' + model.spec, 27, model.accent, 'left', 520)
        label(995, 282, index + 1 + ' / ' + fleet.length, 33, muted, 'right', 105)
        api.tracks.forEach((track, i) => {
          const x = 40 + (i % 3) * 379,
            y = 357 + Math.floor(i / 3) * 110,
            selected = api.track() === i
          button(x, y, 361, 96, '', () => api.select(i), selected)
          track.map(ctx, x + 17, y + 14, 88, 68, [], selected ? accent : muted, 4)
          label(x + 122, y + 32, track.name, 30, pale, 'left', 218)
          const loading = selected && api.loading()
          const caption = loading ? 'Preparing…' : (track.length / 1000).toFixed(2) + ' km'
          label(x + 122, y + 68, caption, 25, loading ? accent : muted)
        })
        ;['eventType', 'period', 'weather', 'gearing', 'difficulty'].forEach((id, i) => {
          const select = el(id)
          const x = 40 + i * 226
          button(x, 578, 216, 94, '', () => {
            select.selectedIndex = (select.selectedIndex + 1) % select.options.length
            select.dispatchEvent(new Event('change'))
          })
          label(x + 16, 606, ['EVENT', 'TIME OF DAY', 'WEATHER', 'GEARS', 'DIFFICULTY'][i], 21, muted)
          label(x + 16, 644, select.value, 32, pale, 'left', 158)
          label(x + 191, 628, '›', 41, accent, 'center')
        })
      } else if (page === 1) {
        const ids = [
          'touchDrive',
          'stickThrottle',
          'mirrors',
          'reflections',
          'trace',
          'distance',
          'particles',
          'motion',
          'v8',
          'toy',
          'audio',
          'bodyPose',
          'halos',
          'cornerGuide',
        ]
        const names = [
          'Touch controller driving',
          'Right-hand stick throttle',
          'Live mirrors',
          'Moving reflections',
          'Ray-traced reflections',
          'Distant scenery',
          'Particles and confetti',
          'Motion effects',
          'V8 on all cars',
          'Fox charm',
          'Game sound',
          'Body poses',
          'Neon glow',
          'Corner guide',
        ]
        ids.forEach((id, i) => {
          const on = id === 'audio' ? api.audio.enabled : el(id).checked
          const x = 40 + (i % 2) * 566,
            y = 220 + Math.floor(i / 2) * 53
          const available = !el(id).disabled
          button(x, y, 552, 46, '', available ? () => api.toggleSetting(id) : null)
          label(x + 19, y + 23, names[i], 29, available ? pale : '#838b96')
          label(
            x + 525,
            y + 23,
            available ? (on ? 'ON' : 'OFF') : '—',
            28,
            available && on ? '#63e4b7' : muted,
            'right',
          )
        })
        ;['sunlight', 'warmth'].forEach((id, i) => {
          const slider = el(id)
          step(
            40 + i * 566,
            597,
            552,
            i ? 'Blue to yellow' : 'Sunlight',
            slider.value + '%',
            (d) => {
              slider.valueAsNumber += 10 * d
              slider.oninput()
            },
            84,
          )
        })
      } else if (page === 5) {
        graphicsPage()
      } else if (page === 4) {
        displayPage()
      } else if (page === 3) {
        setupPage()
      } else {
        seat(232, 207)
        button(419, 361, 340, 78, 'Reset mirrors', api.resetMirrors)
        button(
          780,
          361,
          380,
          78,
          api.real() ? 'XR body · Room' : 'XR body · Virtual',
          api.toggleBody,
          api.real(),
        )
        label(40, 480, api.bodyStatus(), 28, muted)
        const pair = el('pairFeet')
        button(40, 510, 371, 77, pair.textContent, pair.disabled ? null : () => pair.click())
        button(425, 510, 370, 77, 'Calibrate pedals', () => el('calibrate').click())
        button(809, 510, 351, 77, 'Clear pedals', () => el('clearPedals').click())
        label(40, 621, el('cameraStatus').textContent, 29, '#7ce7c7')
        label(40, 667, el('pedalStatus').textContent, 27, pale)
      }
      if (page === 0 || page === 2) {
        label(40, 718, 'PAINT', 26, muted)
        api.paintColors.forEach((hex, i) => {
          const x = 150 + i * 85
          const active = el('paint').value === hex
          button(x, 688, 73, 58, '', () => api.applyPaint(hex), active)
          rect(x + 7, 695, 59, 44, hex, active ? pale : null, 10)
        })
        button(1005, 688, 155, 58, 'Factory', () => api.applyPaint(null), false, 27)
      } else if (page === 1)
        label(
          40,
          720,
          el('touchDrive').checked && api.tracking.gestures.controller
            ? 'One stick 180° · Both 360°   /   L brake · R gas   /   Click left stick to switch views'
            : el('stickThrottle').checked
              ? 'Stick forward · Gas      Back · Brake or reverse      Wheel − / + · Shift'
              : 'Touch a button or aim and pinch   /   XR shows your room',
          26,
          muted,
        )
      if (garage) {
        const walk = page === 0 && api.mode() === 'VR'
        button(40, 759, walk ? 295 : 453, 77, 'Recenter seat', () => api.tracking.center(false))
        if (walk) button(351, 759, 212, 77, 'Walk', api.loading() ? null : api.walk)
        const shortcut = page === 0 && api.tracking.gestures.controller
        button(
          walk ? 579 : 510,
          759,
          walk ? 581 : 650,
          77,
          shortcut ? 'A   /   Enter cockpit   ›' : 'Enter cockpit   ›',
          api.drive,
          'primary',
          37,
        )
      } else {
        button(40, 759, 453, 77, 'Gears · ' + el('gearing').value, api.transmission)
        button(
          510,
          759,
          650,
          77,
          mode === 'ready' ? 'Start' : mode === 'finish' ? 'Retry' : 'Resume',
          api.run,
          'primary',
          37,
        )
      }
    }
    map.needsUpdate = true
    dirty = false
  }
  function find(x, y) {
    return zones.find((r) => hit(r, W / 2 + (x * W) / width, H / 2 - (y * W) / width))
  }
  function project(s) {
    if (!s.ray) return
    ray.origin.copy(s.ray.position).applyMatrix4(laser)
    ray.direction.set(0, 0, -1).applyQuaternion(s.ray.orientation).transformDirection(laser)
    if (ray.origin.z < 0 || ray.direction.z > -0.06) return
    ray.at(-ray.origin.z / ray.direction.z, point)
    return true
  }
  function aim(s) {
    if (project(s)) return find(point.x, point.y)
  }
  return {
    show,
    near(s) {
      if (!mode) return false
      return (s.tips ?? [s.p]).some((tip) => {
        if (!tip) return false
        point.copy(tip).applyMatrix4(matrix)
        return (
          Math.abs(point.z) < 0.085 && Math.abs(point.x) < width * 0.52 && Math.abs(point.y) < width * 0.38
        )
      })
    },
    get inSettings() {
      return !!mode && page !== 0
    },
    get profiling() {
      return !!mode && page >= 4
    },
    get calibrating() {
      return !!mode && page === 2
    },
    blocks(s) {
      if (!mode) return false
      point.copy(s.tip ?? s.p).applyMatrix4(matrix)
      return (Math.abs(point.z) < 0.09 && !!find(point.x, point.y)) || !!aim(s)
    },
    update(g, dt, interactive = true) {
      if (!mode) return
      gripOnly = g.hands.some((hand) => hand.raw?.mirrorGripOnly)
      controller = !!g.controller || g.hands.some((hand) => hand.raw?.buttons)
      const info =
        api.bodyStatus() +
        el('cameraStatus').textContent +
        el('pedalStatus').textContent +
        api.mode() +
        api.loading() +
        api.tracking.height +
        !!g.controller +
        controller +
        gripOnly +
        (page >= 4 ? api.video.stats + api.video.rateStatus + api.video.work : '')
      if (info !== status) {
        status = info
        positionPanel()
        dirty = true
      }
      if (dirty) draw()
      lock = Math.max(0, lock - dt)
      // The grip can cross the short fingertip plane while aiming at the
      // full-size panel. Only the ray should drive a controller drag.
      const { press, hover } = touch.sample(g.hands, matrix, find, true)
      let active = press,
        over = hover?.hit
      for (const [i, p] of pointers.entries()) {
        const s = g.hands[i].raw
        const down = !!(s?.pinched || s?.buttons?.[0]?.pressed)
        const rising = down && !p.down
        p.down = down
        p.dot.visible = false
        if (drag?.i === i) {
          // Keep tracking the original finger/ray even past the rail ends.
          const direct = drag.tip != null
          const tip = s?.tips?.[drag.tip] ?? s?.p
          const valid = s && interactive && (direct ? point.copy(tip).applyMatrix4(matrix) : project(s))
          if (valid && (direct ? point.z < 0.04 : down)) {
            moveSlider(point.y)
            p.dot.visible = true
            p.dot.position.set(point.x / width, point.y / width, 0.008)
            p.dot.material.color.setHex(0xffffff)
          } else {
            drag = null
            dirty = true
            touch.reset()
            lock = 0.19
          }
          continue
        }
        if (!s || g.hands[i].target) continue
        if (hover?.i === i) {
          p.dot.visible = true
          p.dot.position.set(hover.p.x / width, hover.p.y / width, 0.008)
          p.dot.material.color.setHex(0xffffff)
          continue
        }
        const item = aim(s)
        if (!item) continue
        p.dot.visible = true
        p.dot.position.set(point.x / width, point.y / width, 0.008)
        p.dot.material.color.setHex(down ? 0xff681b : 0xffffff)
        over ??= item
        if (rising && !active) active = { hit: item, i, p: point.clone() }
      }
      if (hovered !== (over?.id ?? '')) {
        hovered = over?.id ?? ''
        dirty = true
      }
      if (interactive && active && !lock && !drag) {
        g.pulse(active.i, 0.45, 35)
        lock = 0.19
        if (active.hit.id === 'seat') {
          const hand = g.hands[active.i].raw
          const dash = laserMovesDash && active.tip == null && !!hand.buttons && !hand.pinched
          drag = { i: active.i, zone: active.hit, tip: active.tip, dash }
          moveSlider(active.p.y)
        } else active.hit.fn()
        dirty = true
      }
      if (dirty && mode) draw()
    },
  }
}

export function walkHint(camera) {
  const map = texture(1024, 116, (ctx, w, h) => {
    ctx.fillStyle = '#0c121deb'
    ctx.beginPath()
    ctx.roundRect(0, 0, w, h, 22)
    ctx.fill()
    ctx.textAlign = 'center'
    ctx.font = 'bold 39px Barlow,sans-serif'
    ctx.fillStyle = '#ffffff'
    ctx.fillText('Left stick to walk    ·    Right stick to turn', w / 2, 48, 990)
    ctx.font = 'bold 32px Barlow,sans-serif'
    ctx.fillStyle = '#ff9966'
    ctx.fillText('Back to menu    /    Press B or hold both pinches', w / 2, 93, 990)
  })
  const hint = plane(
    camera,
    picture(map, { transparent: true, depthTest: false, depthWrite: false, fog: false }),
    0,
    -0.55,
    -1.65,
    1.17,
    (1.17 * 116) / 1024,
  )
  hint.renderOrder = 8
  hint.visible = false
  return hint
}
