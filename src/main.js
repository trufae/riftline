import './style.css'
import * as T from 'three'
import { Track, courses, clamp, damp, mod } from './track.js'
import { Race, STEP } from './race.js'
import { Tracking, Keyboard } from './controls.js'
import { buildWorld } from './world.js'
import { cockpit, finishFov, makeHands } from './cockpit.js'
import { vrMenu, walkHint } from './vr-menu.js'
import { CircuitWalk, outsideSeat } from './walk.js'
import { VideoSettings, displayChoices, pixelSize, dimensions } from './display.js'
import { StereoBuffer } from './stereo.js'
import { FrameMeter } from './frame-meter.js'
import { vehicle, ghostCar } from './cars.js'
import { climate, windshield, Sound } from './weather.js'
import { group } from './mesh.js'
import { headlamps, circuitSky } from './light.js'
import { reflections } from './reflection.js'
import { fleet } from './fleet.js'
import { carSetup } from './tuning.js'
import { suggestedTires } from './setup.js'
import { Pedals } from './pedals.js'
import { effects, rush } from './effects.js'
import { finishConfetti } from './sugar.js'
import { standalone } from './platform.js'
import { CockpitFade, seatViewsReady } from './transition.js'

const el = (id) => document.getElementById(id)
const renderer = new T.WebGLRenderer({
  canvas: el('view'),
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
})
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
renderer.shadowMap.autoUpdate = false
renderer.xr.enabled = true
renderer.xr.setReferenceSpaceType('local')
let storage
try {
  storage = window.localStorage
} catch {}
const video = new VideoSettings(renderer.xr, storage, renderer.capabilities.maxTextureSize)
const meter = new FrameMeter(renderer)
let stereo
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(73, 1, 0.038, 920)
const entry = new CockpitFade(scene)
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
const walk = new CircuitWalk()
scene.add(walk.root)
const hint = walkHint(camera)
const rig = group(scene),
  cabin = cockpit(rig),
  rain = windshield(cabin.eye, cabin.air)
const fx = effects(scene),
  confetti = finishConfetti(rig)
const lamps = headlamps(rig),
  reflected = reflections(),
  pedals = new Pedals(),
  speedFX = rush(cabin.air)
const garageCars = [vehicle(scene, 0, true)]
const ghost = ghostCar(scene)
const solo = () => el('eventType').value === 'Time trial'
el('eventType').onchange = () => {
  el('startLabel').textContent = solo() ? 'Start trial' : 'Start race'
}
let selection = 0,
  showroom = garageCars[0],
  orbit = 0,
  chosenTime = false
const settings = { room: false }
const paintColors = [
  '#030304',
  '#c4cbd0',
  '#fcfaf2',
  '#eb1931',
  '#ff7514',
  '#ffc329',
  '#169c65',
  '#04bcd7',
  '#255dff',
  '#992bd9',
]
const paintKey = () => 'rl-paint-' + fleet[selection].name
function applyPaint(color, save = true) {
  const factory = '#' + fleet[selection].color.toString(16).padStart(6, '0')
  const hex = /^#[0-9a-f]{6}$/i.test(color) ? color : factory
  showroom.color.set(hex)
  settings.carColor = showroom.color.getHex()
  el('paint').value = el('pitPaint').value = hex
  for (const [i, button] of [...el('swatches').children].entries())
    button.setAttribute('aria-pressed', String(paintColors[i] === hex))
  if (save) {
    try {
      if (hex === factory) localStorage.removeItem(paintKey())
      else localStorage.setItem(paintKey(), hex)
    } catch {}
  }
}
for (const [i, hex] of paintColors.entries()) {
  const b = document.createElement('button')
  b.style.backgroundColor = hex
  b.title = ['Black', 'Silver', 'Ivory', 'Red', 'Orange', 'Yellow', 'Green', 'Cyan', 'Blue', 'Violet'][i]
  b.setAttribute('aria-label', b.title + ' paint')
  b.onclick = () => applyPaint(hex)
  el('swatches').append(b)
}
el('factory').onclick = () => applyPaint(null)
el('paint').oninput = el('pitPaint').oninput = (e) => applyPaint(e.target.value)
const setup = carSetup((selected) => {
  showroom.fitTires(selected.tires)
  if (phase !== 'garage') {
    Object.assign(race.player, selected)
    race.nextAdvice = 0
  }
})
function chooseCar(index) {
  showroom.root.visible = false
  showroom.damage.update([])
  const old = showroom
  selection = mod(index, fleet.length)
  showroom = garageCars[selection] ??= vehicle(scene, selection, true)
  showroom.root.visible = true
  showroom.root.position.copy(old.root.position)
  showroom.root.rotation.copy(old.root.rotation)
  showroom.root.scale.copy(old.root.scale)
  let saved
  try {
    saved = localStorage.getItem(paintKey())
  } catch {}
  applyPaint(saved, false)
  const info = fleet[selection]
  setup.load(info)
  showroom.fitTires(setup.selected.tires)
  orbit = Math.PI - 1.41
  const photo = el('carPhoto')
  photo.hidden = !info.photo
  if (info.photo) {
    photo.src = './assets/' + info.photo + '.jpg'
    photo.alt = info.name + ' reference photo'
  }
  el('model').textContent = info.name
  el('model').style.color = info.accent
  el('spec').textContent = info.engine + ' · ' + (info.ratios.length - 1) + ' speed'
}
try {
  const saved = localStorage.getItem('rl-level')
  if (['Rookie', 'Sport', 'Expert'].includes(saved)) el('difficulty').value = saved
} catch {}
el('prev').onclick = () => chooseCar(selection - 1)
el('next').onclick = () => chooseCar(selection + 1)
chooseCar(1)
function loadLighting() {
  const period = el('period').value
  el('lightingTitle').textContent = period + ' lighting'
  for (const slider of document.querySelectorAll('#lighting input')) {
    const key = 'rl-' + period + '-' + slider.id
    slider.value = slider.defaultValue
    try {
      slider.value = localStorage.getItem(key) ?? slider.defaultValue
    } catch {}
    const apply = () => {
      settings[slider.id] = slider.valueAsNumber / 100
      slider.nextElementSibling.value = slider.value + '%'
    }
    apply()
    slider.oninput = () => {
      apply()
      try {
        localStorage.setItem(key, slider.value)
      } catch {}
    }
  }
}
if (standalone) {
  el('bodyPose').disabled = true
  el('bodyPose').checked = false
}
function graphicsControls() {
  el('trace').disabled = !settings.reflections
  el('distance').disabled = settings.lowScenery
}
for (const option of document.querySelectorAll('#visuals input, #stickThrottle, #touchDrive, #cornerGuide')) {
  try {
    const stored = localStorage.getItem('rl-' + option.id)
    if (!option.disabled && stored != null) option.checked = stored === 'true'
  } catch {}
  settings[option.id] = option.checked
  option.onchange = () => {
    settings[option.id] = option.checked
    try {
      localStorage.setItem('rl-' + option.id, String(option.checked))
    } catch {}
    graphicsControls()
    resetProfile()
  }
}
graphicsControls()
el('tune').onclick = el('options').onclick = el('pitSettings').onclick = () => {
  if (phase === 'race') action('pause')
  const weather = setupWeather()
  el('setupWeather').textContent = weather.label + ' · ' + suggestedTires(weather).name + ' recommended'
  el('automatic').checked = el('gearing').value === 'Automatic'
  el('settings').showModal()
  el('settings').scrollTop = 0
}
el('automatic').onchange = () => {
  if (phase === 'garage') el('gearing').value = el('automatic').checked ? 'Automatic' : 'Manual'
  else action('gearMode')
}
for (const b of document.querySelectorAll('#settings button.dismiss,#settings button.done'))
  b.onclick = () => el('settings').close()
el('period').onchange = () => {
  chosenTime = true
  loadLighting()
}
const weatherAt = (t) =>
  climate(phase === 'garage' ? el('weather').value : mode, t, track.id, el('period').value)
const setupWeather = () => weatherAt(phase === 'garage' ? 0 : Math.max(0, race.time))
const opponents = new Map()
let cars = []
const tracks = courses.map((_, i) => new Track(i))
const audio = new Sound(),
  tracking = new Tracking(renderer.xr)
const keyboard = new Keyboard(action)
let world,
  track,
  race,
  phase = 'garage',
  last = 0,
  time = 0,
  acc = 0,
  frameCount = 0,
  queuedShift = 0
let mode = 'Dynamic',
  thirdPerson = false,
  yaw = 0,
  pitch = 0,
  drag = null,
  impact = 0
const xr = () => renderer.xr.isPresenting
let display = 'Web',
  changing = false
let pending, previousWorld, queuedRace
const supports = { Web: !standalone, VR: !!navigator.xr, XR: !!navigator.xr }
const stage = group(scene),
  garageHands = makeHands(stage)
stage.visible = false
const roomLight = new T.HemisphereLight(0xfffaff, 0x646079, 2.4)
stage.add(roomLight)
const panel = vrMenu({
  tracking,
  video,
  setVideo,
  audio,
  tracks,
  mode: () => display,
  supports: (key) => supports[key],
  switchMode,
  selection: () => selection,
  setup,
  setupWeather,
  track: () => pending?.id ?? track.id,
  loading: () => !!pending,
  choose: chooseCar,
  paintColors,
  applyPaint,
  select,
  drive: grid,
  walk: () => toggleWalk(),
  run: () => action(phase === 'ready' ? 'start' : 'resume'),
  transmission: () => action('gearMode'),
  garage,
  resetMirrors: cabin.resetMirrors,
  real: () => settings.roomBody,
  toggleBody: () => toggleSetting('roomBody'),
  toggleSetting,
  bodyStatus: () =>
    !settings.bodyPose
      ? 'Body poses off · Pedal animation'
      : tracking.body.legs.every((l) => l?.toes)
        ? 'Body poses available · Legs and feet'
        : tracking.body.legs.some(Boolean)
          ? 'Leg poses available · Pedal animation'
          : 'No leg poses · Pedal animation',
})
// Native DOM clicks dispatch events but don't toggle checkboxes.
function toggleSetting(id) {
  const option = el(id)
  if (option.disabled) return
  if (!standalone || option.type !== 'checkbox') return option.click()
  option.checked = !option.checked
  option.dispatchEvent(new Event('change'))
}
tracking.mirrors = (samples, g) => cabin.grabMirrors(samples, g, settings.mirrors && cabin.eye.visible, panel.blocks)
tracking.nearPanel = (s) => panel.near(s) || (phase === 'race' && cabin.eye.visible && cabin.nearControls(s))
function fadeControls() {
  for (const id of ['garage', 'playModes']) {
    const controls = el(id)
    controls.style.opacity = entry.active ? String(1 - entry.opacity) : ''
    controls.inert = entry.blocking || entry.opacity === 1
  }
}
function transition(kind) {
  entry.start(kind)
  drag = null
  fadeControls()
}
function updateModeUI() {
  el('garage').hidden = xr() || phase !== 'garage'
  el('playModes').hidden = xr() || phase === 'garage'
  el('pit').textContent = phase === 'race' ? 'Pause' : phase === 'finish' ? 'Retry' : 'Resume'
  el('changeView').disabled = phase !== 'race'
  el('changeView').textContent = cabin.chase.visible ? 'Cockpit' : 'Chase'
  el('webVR').disabled = !supports.VR
  el('webXR').disabled = !supports.XR
  el('enterXR').hidden = !supports.XR
  el('enter').classList.toggle('primary', supports.VR)
  el('start').classList.toggle('secondary', supports.VR)
}
function raceView() {
  if (phase === 'finish') return cabin.finish
  return phase === 'race' && thirdPerson ? cabin.chase : cabin.eye
}
function updatePanel() {
  const view = raceView()
  if (!view.visible) {
    cabin.setView(view, showroom.chassis)
    showroom.setMoving(view === cabin.chase)
    if (phase !== 'garage') {
      showroom.root.visible = view !== cabin.eye
      if (showroom.root.visible) {
        showroom.root.scale.setScalar(1)
        showroom.update(race.player, 0, setupWeather(), track)
      }
      if (view === cabin.finish) fx(0, null, 0, false)
      if (xr()) tracking.mount(view, camera)
      else {
        view.add(camera)
        if (view === cabin.finish) {
          camera.fov = finishFov(camera.aspect)
          camera.updateProjectionMatrix()
        }
      }
    }
  }
  const show = xr() && phase !== 'race' && !walk.active
  panel.show(show ? phase : '', phase === 'garage' ? stage : view)
  updateModeUI()
}
function resize() {
  if (xr()) return
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight)
  const dpr = window.devicePixelRatio || 1
  const size = (choice) => pixelSize(choice, w * dpr, h * dpr, video.maxSize)
  const selected = size(video.selected.resolution)
  renderer.setSize(selected.width, selected.height, false)
  for (const option of el('resolution').options) {
    const native = option.value === 'Native'
    option.textContent = (native ? 'Native · ' : '') + dimensions(size(native ? 'Native' : Number(option.value)))
  }
  camera.aspect = w / h
  if (phase === 'finish') camera.fov = finishFov(camera.aspect)
  camera.updateProjectionMatrix()
}
function resetProfile() {
  video.resetMeter()
  meter.reset()
  el('renderStats').textContent = 'Measuring frame rate…'
}
function setVideo(key, value) {
  video.choose(key, value)
  resetProfile()
  el(key).value = String(value)
  if (key === 'resolution') resize()
}
for (const [key, choices] of Object.entries(displayChoices)) {
  const select = el(key)
  for (const choice of choices) {
    const option = document.createElement('option')
    option.value = String(choice)
    option.textContent = choice + (key === 'refresh' ? ' fps' : '')
    select.append(option)
  }
  select.value = String(video.selected[key])
  select.onchange = () => setVideo(key, choices[select.selectedIndex])
}
resize()
window.addEventListener('resize', resize)
const buttons = tracks.map((t, i) => {
  const button = document.createElement('button'),
    map = document.createElement('canvas')
  map.width = 196
  map.height = 146
  button.append(map, document.createTextNode(t.name))
  button.onclick = () => select(i)
  el('tracks').append(button)
  return button
})
function showCircuit(i) {
  const selected = tracks[i]
  const [a, b] = selected.name.split(' ')
  el('title').innerHTML = a + '<br>' + b
  el('title').classList.toggle('long', Math.max(a.length, b.length) > 7)
  el('type').textContent = selected.type + (selected.gravel ? ' · Mixed surface' : '')
  el('number').textContent = '0' + (i + 1)
  el('length').textContent = (selected.length / 1000).toFixed(2) + ' km'
  buttons.forEach((b, j) => {
    if (b.getAttribute('aria-pressed') === String(i === j)) return
    b.classList.toggle('chosen', i === j)
    b.setAttribute('aria-pressed', String(i === j))
    const c = b.firstChild.getContext('2d')
    c.clearRect(0, 0, 196, 146)
    tracks[j].map(c, 19, 10, 158, 126, [0], i === j ? '#ff7b3b' : '#e0e5e9', 6)
  })
}
function loading(active) {
  el('tracks').setAttribute('aria-busy', String(active))
  el('garage').classList.toggle('switching', active)
  el('circuitStatus').textContent = active ? 'Preparing ' + tracks[pending.id].name : ''
}
function periodFor(id) {
  return chosenTime ? el('period').value : ['Day', 'Night', 'Afternoon', 'Night', 'Morning', 'Day'][id]
}
function mount(next) {
  if (world) {
    scene.remove(world.root)
    if (previousWorld && previousWorld !== next) previousWorld.dispose()
    previousWorld = world
  }
  track = next.track
  world = next
  scene.add(world.root)
  reflected.reset()
  el('period').value = periodFor(track.id)
  loadLighting()
  park()
}
function select(i) {
  if (entry.blocking || phase !== 'garage' || i === (pending?.id ?? track.id)) return
  pending?.builder?.return()
  pending?.ready?.dispose()
  pending = queuedRace = null
  showCircuit(i)
  if (track.id !== i) {
    const cached = previousWorld?.track.id === i
    pending = {
      id: i,
      prepared: false,
      builder: cached ? null : buildWorld(scene, tracks[i]),
      sky: circuitSky(tracks[i], periodFor(i)),
      start: performance.now(),
    }
  }
  loading(!!pending)
}
// Advancing from the renderer's loop also works when XR owns the frame clock.
function prepareCircuit() {
  const job = pending
  if (job.sky?.image) {
    renderer.initTexture(job.sky)
    job.sky = null
    return
  }
  if (job.builder) {
    const deadline = performance.now() + (xr() ? 3 : 7)
    try {
      do {
        const step = job.builder.next()
        if (step.done) {
          job.ready = step.value
          job.builder = null
          break
        }
      } while (performance.now() < deadline)
    } catch (error) {
      console.error(error)
      select(track.id)
      notice('Could not load that circuit. Please choose another one.')
      return
    }
  }
  // Give the panorama time to decode, with a fallback for missing assets.
  if (job.builder || (job.sky && performance.now() - job.start < 1500)) return
  job.prepared = true
  if (!entry.active) transition(queuedRace ? 'seat' : 'circuit')
}
function park() {
  // Park beyond the line, with the panoramic view open above the bonnet.
  showroom.park()
  showroom.root.scale.setScalar(1)
  const p = track.at(34, -1.47)
  showroom.root.position.set(p.x, p.y + p.bank * -1.47 + 0.019, p.z)
  showroom.root.rotation.set(p.grade, -p.h, p.bank, 'YXZ')
  rig.visible = false
  cars.forEach((v) => (v.root.visible = false))
  camera.fov = 44
  camera.updateProjectionMatrix()
}
function firstWorld() {
  const builder = buildWorld(scene, tracks[0])
  let step
  do {
    step = builder.next()
  } while (!step.done)
  return step.value
}
mount(firstWorld())
showCircuit(0)
const firstSky = circuitSky(track, el('period').value)
const firstSkyDeadline = performance.now() + 1500

function notice(message) {
  el('notice').hidden = false
  el('notice').textContent = message
  clearTimeout(notice.timer)
  notice.timer = setTimeout(() => (el('notice').hidden = true), 7000)
}
function garage() {
  if (entry.active || phase === 'garage') return
  audio.stopMusic()
  transition('garage')
}
function enterGarage() {
  if (walk.active) endWalk()
  ghost.hide()
  fx(0, null, 0, false)
  reflected.reset()
  phase = 'garage'
  showroom.root.visible = true
  park()
  stage.visible = xr()
  world.root.visible = true
  if (xr()) {
    tracking.mount(stage, camera)
    tracking.center(false)
  } else {
    scene.add(camera)
    resize()
  }
  el('notice').hidden = true
  updatePanel()
}
function grid() {
  if (entry.blocking || walk.active) return
  if (pending || entry.active) {
    queuedRace = true
    if (pending) el('circuitStatus').textContent = 'Starting on ' + tracks[pending.id].name
    return
  }
  queuedRace = false
  audio.stopMusic()
  transition('seat')
}
function enterCockpit(inVR) {
  stage.visible = false
  world.root.visible = true
  if (inVR) tracking.center(false)
  ghost.hide()
  mode = el('weather').value
  race = new Race(track, el('gearing').value === 'Automatic', selection, el('difficulty').value, solo())
  Object.assign(race.player, setup.selected)
  const startingTires = suggestedTires(weatherAt(0))
  for (const other of race.cars) if (other !== race.player) other.tires = startingTires
  // Old Rain ghosts were recorded at full intensity.
  const trialWeather = mode === 'Heavy Rain' ? 'Rain' : mode === 'Rain' ? 'Moderate Rain' : mode
  const recordType = race.trial ? 'riftline-trial-v1-' + trialWeather : 'riftline-best'
  race.recordKey = [recordType, track.id, selection, race.difficulty].join('-')
  try {
    localStorage.setItem('rl-level', race.difficulty)
  } catch {}
  race.lights = el('period').value === 'Night' ? 1 : 0
  reflected.reset()
  try {
    const saved = localStorage.getItem(race.recordKey)
    if (race.trial) race.trial.load(JSON.parse(saved))
    else race.record = Number(saved) || Infinity
  } catch {}
  phase = inVR ? 'ready' : 'race'
  thirdPerson = false
  acc = 0
  queuedShift = 0
  last = 0
  yaw = pitch = 0
  impact = 0
  keyboard.held.clear()
  keyboard.shift = keyboard.turn = 0
  rig.visible = true
  showroom.root.visible = false
  showroom.damage.update(race.player.dents)
  cabin.setCar(showroom.exterior(), showroom.damage.cracks)
  cars.forEach((v) => (v.root.visible = false))
  cars = race.cars.slice(1).map(({ model }) => {
    if (!opponents.has(model)) opponents.set(model, vehicle(scene, fleet.indexOf(model)))
    const rival = opponents.get(model)
    rival.root.visible = true
    return rival
  })
  updatePanel()
  document.activeElement?.blur()
  if (inVR) tracking.mount(cabin.eye, camera)
  else cabin.eye.add(camera)
  camera.position.set(0, 0, 0)
  camera.rotation.set(0, 0, 0)
  camera.fov = 75
  camera.near = 0.038
  camera.far = 920
  camera.updateProjectionMatrix()
}
function action(key) {
  if (entry.blocking && key !== 'audio') return
  if (walk.active) {
    if (key === 'menu' || key === 'center') toggleWalk(true)
    return
  }
  if (el('guide').open || (el('settings').open && key !== 'gearMode')) return
  if (key === 'audio') {
    audio.enabled = !audio.enabled
    if (audio.enabled) audio.listen()
    el('audio').classList.toggle('off', !audio.enabled)
    el('audio').setAttribute('aria-pressed', String(audio.enabled))
    return
  }
  if (key === 'menu') {
    if (phase === 'race' || phase === 'pause') action('pause')
    else if (phase !== 'garage') garage()
    return
  }
  if (phase === 'garage') {
    if (key === 'resume' && !xr() && document.activeElement === document.body) {
      audio.start()
      grid()
    }
    return
  }
  if (key === 'lights') race.lights = race.lights === 1 ? 0 : 1
  if (key === 'cycleLights') race.lights = (race.lights + 1) % 3
  if (key === 'downshift' || key === 'upshift') queuedShift = key === 'upshift' ? 1 : -1
  if (key === 'high') race.lights = race.lights === 2 ? 0 : 2
  if (key === 'gearMode') {
    race.auto = !race.auto
    race.player.autoDelay = 0
    el('gearing').value = race.auto ? 'Automatic' : 'Manual'
  }
  if (key === 'reset' && phase === 'race') race.recover()
  if (key === 'view' && phase === 'race') {
    thirdPerson = !thirdPerson
    pitch = yaw = 0
  }
  if (key === 'center') {
    tracking.center()
    pitch = yaw = 0
  }
  if (key === 'start' && phase === 'ready') phase = 'race'
  else if (key === 'pause' && phase === 'race') {
    phase = 'pause'
    queuedShift = 0
  } else if ((key === 'resume' || key === 'pause') && phase === 'pause') phase = 'race'
  else if (key === 'resume' && phase === 'finish') grid()
  updatePanel()
}
el('audio').onclick = () => action('audio')
// The car and empty parts of the menu pass pointer events through to the
// canvas. A gesture on either surface can unlock browser audio.
function previewAudio() {
  if (phase !== 'garage') return
  if (audio.enabled && (!audio.listening || audio.ctx.state === 'suspended')) audio.listen()
}
for (const event of ['pointerdown', 'click', 'keydown']) window.addEventListener(event, previewAudio)
el('how').onclick = () => el('guide').showModal()
el('close').onclick = el('ok').onclick = () => el('guide').close()
el('start').onclick = () => {
  audio.start()
  grid()
}
el('enter').onclick = el('webVR').onclick = () => switchMode('VR')
el('enterXR').onclick = el('webXR').onclick = () => switchMode('XR')
el('pit').onclick = () => action(phase === 'race' ? 'pause' : 'resume')
el('changeView').onclick = () => action('view')
el('backGarage').onclick = garage
const sessionType = (key) => (key === 'XR' ? 'immersive-ar' : 'immersive-vr')
async function switchMode(key) {
  if (changing || display === key) return
  if (!supports[key] || !window.isSecureContext) {
    notice('This mode needs a compatible headset browser and HTTPS.')
    return
  }
  changing = true
  queuedRace = false
  const fromHeadset = xr()
  let session
  try {
    if (phase === 'race') action('pause')
    if (fromHeadset) await renderer.xr.getSession().end()
    if (key === 'Web') return
    audio.start()
    const features = ['local-floor', 'hand-tracking']
    if (settings.bodyPose) features.push('body-tracking')
    session = await navigator.xr.requestSession(sessionType(key), { optionalFeatures: features })
    session.addEventListener('visibilitychange', () => {
      if (session.visibilityState !== 'visible' && phase === 'race') action('pause')
    })
    video.prepare()
    await renderer.xr.setSession(session)
    video.start(session)
    meter.reset()
    display = key
    settings.room = key === 'XR'
    entry.reveal()
    fadeControls()
    tracking.begin()
    el('notice').hidden = true
    document.activeElement?.blur()
    keyboard.held.clear()
    if (phase === 'garage') {
      stage.visible = true
      tracking.mount(stage, camera)
    } else {
      tracking.mount(raceView(), camera)
      if (phase === 'pause' && race.time === -3) phase = 'ready'
    }
    updatePanel()
  } catch (e) {
    if (session) await session.end().catch(() => {})
    if (standalone) console.error('Could not enter ' + key, e)
    notice(
      fromHeadset ? 'Tap ' + key + ' here to finish switching modes.' : key + ' unavailable. ' + e.message,
    )
  } finally {
    changing = false
  }
  // A failed passthrough switch would otherwise leave the headset without a UI.
  if (standalone && key === 'XR' && !xr()) return switchMode('VR')
}
for (const key of ['VR', 'XR'])
  navigator.xr
    ?.isSessionSupported(sessionType(key))
    .then((ok) => {
      supports[key] = ok
      updateModeUI()
    })
    .catch(() => {
      supports[key] = false
      updateModeUI()
    })
updateModeUI()
renderer.xr.addEventListener('sessionend', () => {
  entry.reveal()
  fadeControls()
  video.stop()
  meter.reset()
  stereo?.dispose()
  stereo = null
  if (walk.active) endWalk()
  display = 'Web'
  settings.room = false
  stage.visible = false
  world.root.visible = true
  cabin.room(false, false)
  tracking.center()
  if (phase === 'garage') enterGarage()
  else {
    phase = race.flagReady ? 'finish' : 'pause'
    yaw = pitch = 0
    raceView().add(camera)
    camera.position.set(0, 0, 0)
    camera.rotation.set(-0.126, 0, 0)
    camera.fov = 75
    updatePanel()
    resize()
  }
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && phase === 'race') action('pause')
})
el('view').onpointerdown = (e) => {
  if (entry.active || phase === 'finish') return
  if (phase === 'garage') {
    drag = [e.clientX, e.clientY]
    el('view').setPointerCapture(e.pointerId)
    return
  }
  const ray = new T.Raycaster()
  ray.setFromCamera(
    new T.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2),
    camera,
  )
  const hit = cabin.eye.visible && cabin.pick(ray)
  if (hit) {
    action(hit)
    return
  }
  drag = [e.clientX, e.clientY]
  el('view').setPointerCapture(e.pointerId)
}
el('view').onpointermove = (e) => {
  if (drag) {
    if (phase === 'garage') {
      orbit += (e.clientX - drag[0]) * 0.009
      drag[0] = e.clientX
      return
    }
    yaw = clamp(yaw - (e.clientX - drag[0]) * 0.005, -2.1, 2.1)
    pitch = clamp(pitch - (e.clientY - drag[1]) * 0.005, -1.2, 0.9)
    drag = [e.clientX, e.clientY]
  }
}
el('view').onlostpointercapture = () => (drag = null)

function preview() {
  const short = camera.aspect < 0.94
  const a = orbit + (short ? 0.59 : 0.654 + 0.039 * Math.sin(time * 0.23))
  const distance = short
    ? 6.65 / camera.aspect ** 0.54
    : Math.max(5.91, 11.39 / camera.aspect) * Math.max(1, fleet[selection].chassis.halfLength / 2.29)
  const p = showroom.root.position
  const side = -Math.sin(a),
    back = Math.cos(a)
  camera.position.set(
    p.x + side * distance,
    p.y + (short ? 1.4 : 1.42 + 0.067 * Math.sin(time * 0.31)),
    p.z + back * distance,
  )
  camera.lookAt(
    p.x - (short ? 0 : back * 1.01),
    p.y + (short ? 0.59 : 0.764),
    p.z + (short ? 0 : side * 1.01),
  )
  const weather = weatherAt(time * 0.22)
  audio.ambience?.(track.id, weather, 0, audio.enabled)
  pedals.update()
  world.update(34, camera.position, time, weather, null, settings)
  showroom.paintLights(false, weather.wet, weather.night)
  reflected.update(renderer, scene, rig, world, [], null, settings, weather.wet, frameCount, showroom.root)
  if (race) audio.update(race, weather, false)
}
function immersiveGarage(frame, dt) {
  tracking.read(frame, dt, true, walk.active ? 'walk' : phase)
  const g = tracking.gestures
  const head = tracking.base && frame.getViewerPose(tracking.base)?.transform.position
  if (walk.active) {
    if (head) walkView(frame, dt, g)
    return
  }
  if (!entry.active && g.action === 'center') tracking.center()
  if (g.controller && g.action === 'resume' && !panel.inSettings) grid()
  const p = track.at(34, -1.47)
  stage.rotation.set(0, -p.h + 0.03, 0)
  stage.position.set(p.x - 4.1, p.y + 1.17, p.z + 3.45)
  if (settings.room) {
    stage.position.set(0, 0, 0)
    stage.rotation.set(0, 0, 0)
    showroom.root.position.set(0.82, -0.36, -0.72)
    showroom.root.scale.setScalar(0.207)
    showroom.root.rotation.set(0, -0.35 + time * 0.11, 0)
  }
  roomLight.visible = settings.room
  world.root.visible = !settings.room
  if (head && display === 'VR' && !panel.inSettings && !entry.active && !pending && !g.action) {
    const intent = walk.garageIntent(frame.session.inputSources, head)
    if (intent) {
      startGarageWalk(intent)
      if (walk.active) return walkView(frame, dt, g)
    }
  }
  const weather = weatherAt(time * 0.22)
  audio.ambience?.(track.id, weather, 0, audio.enabled)
  world.update(34, stage.position, time, weather, null, settings)
  showroom.paintLights(false, weather.wet, weather.night)
  if (!settings.room) {
    stage.visible = false
    reflected.update(renderer, scene, rig, world, [], null, settings, weather.wet, frameCount, showroom.root)
    stage.visible = true
  }
  if (race) audio.update(race, weather, false)
  garageHands(g)
  pedals.update(null, panel.calibrating)
  panel.update(g, dt, !entry.blocking && entry.opacity < 1)
}
const neck = new T.Vector3(0, -0.105, 0.108),
  look = new T.Euler()
// Cover button-driven jumps. Physical steps keep the same tracked pose.
function toggleWalk(recenter = false) {
  if (entry.active || pending || !tracking.base) return
  walk.recenter = recenter
  transition('walk')
}
function startGarageWalk(intent) {
  if (display !== 'VR' || pending || !tracking.base) return
  walk.beginGarage(track, tracking.seat, tracking.pose, showroom.root.position, intent)
  walk.root.add(camera)
  stage.visible = false
  updatePanel()
}
function startWalk(physical) {
  if (!tracking.base || phase === 'race' || phase === 'garage') return
  // Physical walks start at the driver's seat, even during the aerial shot.
  if (phase === 'finish') tracking.mount(cabin.eye, camera)
  walk.begin(track, race.player, tracking.seat, tracking.pose, physical)
  walk.root.add(camera)
  cabin.room(false, false)
  rig.visible = false
  ghost.hide()
  showroom.root.scale.setScalar(1)
  showroom.root.visible = true
  showroom.update(race.player, 0, setupWeather(), track)
  updatePanel()
}
function endWalk(recenter = false) {
  walk.active = hint.visible = false
  if (phase === 'garage') {
    stage.visible = true
    tracking.mount(stage, camera)
  } else {
    showroom.root.visible = phase === 'finish'
    rig.visible = true
    tracking.mount(raceView(), camera)
  }
  tracking.touch.turn = 0
  if (recenter) tracking.center()
  updatePanel()
}
function rivals(center, dt, weather) {
  cars.forEach((v, i) => {
    const other = race.cars[i + 1]
    const p = track.frames ? track.surface(other.s, other.road.offset) : other
    const d = (p.x - center.x) ** 2 + (p.z - center.z) ** 2
    v.root.visible = d < 225 ** 2
    if (v.root.visible) v.update(other, dt, weather, track)
  })
}
function walkView(frame, dt, g) {
  const garage = phase === 'garage'
  walk.pinch = !entry.active && g.hands.every((h) => h.raw?.pinched) ? walk.pinch + dt : 0
  if (walk.pinch > 0.8 || g.action === 'menu' || g.action === 'center')
    toggleWalk(garage || g.action === 'center' || outsideSeat(walk.head))
  const vehicles = garage ? [] : cars
  const sources = entry.active ? [] : frame.session.inputSources
  const returned = walk.update(dt, sources, tracking.pose, tracking.seat.position.y, [showroom, ...vehicles])
  if (returned && !entry.active) return endWalk()
  const weather = garage ? weatherAt(time * 0.22) : setupWeather()
  const event = garage ? null : race
  world.update(walk.s, walk.position, time, weather, event, settings)
  if (garage) showroom.paintLights(false, weather.wet, weather.night)
  else rivals(walk.position, 0, weather)
  audio.ambience?.(track.id, weather, 0, audio.enabled)
  if (race) audio.update(race, weather, false)
  hint.visible = false
  reflected.update(renderer, scene, rig, world, vehicles, event, settings, weather.wet, frameCount, showroom.root)
  hint.visible = !walk.physical && walk.time < 6
}
function gameplay(frame, dt) {
  const vr = xr() && frame
  const input = vr
    ? tracking.read(frame, dt, race.auto, walk.active ? 'walk' : phase, race.player.speed)
    : keyboard.read(dt, race.player.speed)
  if (walk.active && (!vr || !tracking.base)) return
  if (vr && phase !== 'race' && tracking.base) {
    const viewer = frame.getViewerPose(tracking.base)
    if (!viewer) return
    if (!entry.active && !walk.active && outsideSeat(viewer.transform.position)) startWalk(true)
    if (walk.active) return walkView(frame, dt, tracking.gestures)
  }
  if (vr) {
    const keys = keyboard.read(dt, race.player.speed)
    if (keys.gas || keys.brake) {
      input.gas = keys.gas
      input.brake = keys.brake
      input.pull = keys.pull
      input.stop = 0
    }
  }
  pedals.update(input, panel.calibrating)
  if (input.brake > 0.03) input.gas = 0
  const g = vr ? tracking.gestures : null
  if (g?.action && !entry.active) {
    action(g.action)
    // Keep trigger presses on the pit menu out of the first driving frame.
    if (g.controller && phase === 'race' && ['resume', 'menu'].includes(g.action)) return
  }
  if (phase === 'garage') return
  if (!vr && phase === 'finish') {
    camera.position.set(0, 0, 0)
    camera.rotation.set(0, 0, 0)
  } else if (!vr) {
    if (!drag) {
      yaw = damp(yaw, 0, 6, dt)
      pitch = damp(pitch, 0, 6, dt)
    }
    camera.rotation.set(pitch - 0.126, yaw, 0, 'YXZ')
    // Pivot around the neck so looking around also moves the eye point.
    camera.position
      .copy(neck)
      .negate()
      .applyEuler(look.set(pitch, yaw, 0, 'YXZ'))
      .add(neck)
  }
  const weather = weatherAt(Math.max(0, race.time))
  if (phase === 'race' && !entry.active) {
    acc += dt
    const wasFinished = race.player.finished
    const previousTrace = race.trial?.trace
    if (input.shift) queuedShift = input.shift
    while (acc >= STEP) {
      input.shift = queuedShift
      queuedShift = 0
      race.tick(STEP, input, weather.wet, weather.snow, weather.ice)
      acc -= STEP
    }
    if (race.trial && previousTrace !== race.trial.trace) {
      try {
        localStorage.setItem(race.recordKey, JSON.stringify(race.trial.trace))
      } catch {}
    }
    if (!race.trial && !wasFinished && race.player.finished) {
      try {
        const previous = Number(localStorage.getItem(race.recordKey)) || Infinity
        if (race.player.best < previous) localStorage.setItem(race.recordKey, String(race.player.best))
      } catch {}
    }
    if (race.flagReady) {
      transition('finish')
      audio.finish()
    }
  }
  const c = race.player
  const chase = cabin.chase.visible
  const finished = phase === 'finish'
  const driving = phase === 'race' && !entry.active
  confetti(dt, finished, settings.particles)
  if (chase || finished) showroom.update(c, driving ? dt : 0, weather, track)
  else showroom.damage.update(c.dents)
  if (race.trial) {
    race.ghost = c.lap && !c.finished ? race.trial.ghostAt(race.time - c.split) : null
    ghost.update(showroom, track, race.ghost, c)
  }
  if (g && driving) tracking.touch.feedback(g, c, dt, c.hit > impact + 0.066 ? c.hit : 0)
  impact = c.hit
  cabin.room(false, false)
  cabin.update(
    phase === 'pause' ? 0 : dt,
    race,
    weather,
    input,
    g,
    phase,
    time,
    settings,
    action,
    vr ? tracking.body.legs : null,
    vr ? tracking.pose : camera,
  )
  if (phase === 'garage') return
  lamps(race.lights, weather.night, c.reverse, c.model.chassis)
  const distance = mod(c.s, track.length)
  world.update(distance, rig.position, time, weather, race, settings, finished)
  if (!finished) {
    speedFX(time, c, settings.motion && !race.flagReady)
    fx(driving ? dt : 0, race, weather, settings.particles)
    rain(dt, time, weather.rain, c.speed, settings.particles)
  }
  rivals(rig.position, driving ? dt : 0, weather)
  audio.v8 = settings.v8
  audio.ambience?.(track.id, weather, c.speed, audio.enabled && (driving || phase === 'ready'))
  audio.update(race, weather, driving)
  reflected.update(renderer, scene, rig, world, cars, race, settings, weather.wet, frameCount,
    chase || finished ? showroom.root : null)
  if (chase) return
  if (finished) {
    if (vr) panel.update(g, dt, !entry.active)
    return
  }
  // Spread the two offscreen views over separate frames. The mirror
  // controller still refreshes immediately during a drag or seat change.
  const refresh = settings.reduceCaptures ? frameCount % 2 === 1 : frameCount % 3 !== 0
  if (settings.mirrors) world.capture(true)
  try {
    cabin.reflect(
      renderer, scene, world.sky, settings.mirrors, vr ? tracking.pose : camera, vr ? tracking.height / 100 : 0,
      refresh,
    )
  } finally {
    if (settings.mirrors) world.capture(false)
  }
  if (vr) {
    cabin.room(settings.room, settings.roomBody)
    panel.update(g, dt, !entry.active)
  }
}

function changeScene() {
  if (entry.kind === 'walk') {
    if (walk.active) return endWalk(walk.recenter)
    if (phase === 'garage') return startGarageWalk('button')
    return startWalk(false)
  }
  if (entry.flag) {
    phase = 'finish'
    updatePanel()
    return
  }
  if (entry.kind === 'garage') return enterGarage()
  if (pending) {
    mount(pending.ready ?? previousWorld)
    pending = null
    loading(false)
  }
  // Start pressed during a circuit wipe goes straight to the new grid.
  if (queuedRace) {
    queuedRace = false
    entry.kind = 'seat'
  }
  if (entry.kind === 'seat') enterCockpit(xr())
}
const drawScene = () => entry.render(renderer, scene, camera, settings.motion && !reducedMotion?.matches && !xr())
renderer.setAnimationLoop((now, frame) => {
  if (xr() && (!frame || display === 'Web')) return
  if (!xr() && !video.due(now)) return
  if (xr()) video.updateViews(frame)
  if (video.sample(now, phase === 'race' && !walk.active)) {
    video.work = meter.report()
    if (!xr()) el('renderStats').textContent = [video.stats, video.budget, video.work].join('\n')
  }
  settings.fps = video.fps
  meter.begin(settings.showFPS || panel.profiling || el('settings').open)
  settings.reduceCaptures = xr() && video.busy
  const dt = last ? clamp((now - last) / 1000, 0, 0.066) : 0
  last = now
  time += dt
  frameCount++
  tracking.useBody = settings.bodyPose
  tracking.stickThrottle = settings.stickThrottle
  tracking.touchDrive = settings.touchDrive
  if (pending) prepareCircuit()
  else if (queuedRace && !entry.active) grid()
  if (entry.active) {
    const seated = !xr() || seatViewsReady(frame, renderer.xr, tracking.base)
    const lit = entry.kind !== 'intro' || firstSky.image || performance.now() >= firstSkyDeadline
    const ready = entry.kind === 'walk' ? seated : !pending || pending.prepared
    if (entry.step(dt, seated && lit, ready)) changeScene()
    if (!xr()) fadeControls()
  }
  audio.garage(phase === 'garage' && !walk.active && entry.kind !== 'seat')
  if (phase === 'garage' && xr()) immersiveGarage(frame, dt)
  else if (phase === 'garage') preview()
  else gameplay(frame, dt)
  // Capture after mirrors and reflections, with the full scene visible.
  const parked = phase === 'garage' || phase === 'finish' || walk.active ? showroom.root : null
  renderer.shadowMap.needsUpdate =
    world.root.visible && world.shadows(walk.active ? walk.position : parked?.position ?? rig.position, parked)
  if (video.bufferSize) {
    stereo ??= new StereoBuffer()
    stereo.render(renderer, video.bufferSize, drawScene)
  } else {
    if (stereo) {
      stereo.dispose()
      stereo = null
    }
    drawScene()
  }
  meter.end()
})

entry.reveal()
fadeControls()
// The standalone headset runtime only displays immersive frames.
if (standalone) switchMode('VR')
