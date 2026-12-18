import { setupChoices, surfaces, tires, suspensions } from './setup.js'

const el = (id) => document.getElementById(id)

// The browser and the headset both change the same named presets.
// Store names rather than array indexes so new options can be added later.
export function carSetup(onChange) {
  let key
  const selected = {}
  function draw() {
    for (const [id, options] of Object.entries(setupChoices)) {
      const current = selected[id]
      el(id + 'Hint').textContent = current.hint
      options.forEach((option, i) => {
        el(id).children[i].setAttribute('aria-pressed', String(current === option))
      })
    }
    for (const meter of el('gripLevels').querySelectorAll('meter')) {
      meter.value = selected.tires[meter.dataset.surface]
    }
    el('tune').title = selected.tires.name + ' tires · ' + selected.suspension.name + ' suspension'
  }
  function choose(id, option) {
    selected[id] = option
    draw()
    onChange(selected)
    try {
      localStorage.setItem(
        key,
        JSON.stringify({ tires: selected.tires.name, suspension: selected.suspension.name }),
      )
    } catch {}
  }
  for (const [id, options] of Object.entries(setupChoices)) {
    for (const option of options) {
      const button = document.createElement('button')
      button.textContent = option.name
      button.title = option.hint
      button.onclick = () => choose(id, option)
      el(id).append(button)
    }
  }
  for (const [surface, title] of Object.entries(surfaces)) {
    const label = document.createElement('label')
    label.textContent = title
    const meter = document.createElement('meter')
    meter.dataset.surface = surface
    meter.max = tires[0].dry
    label.append(meter)
    el('gripLevels').append(label)
  }
  return {
    selected,
    choose,
    load(model) {
      key = 'rl-setup-' + model.name
      let saved
      try {
        saved = JSON.parse(localStorage.getItem(key))
      } catch {}
      selected.tires = tires.find((t) => t.name === saved?.tires) ?? tires[0]
      selected.suspension = suspensions.find((s) => s.name === saved?.suspension) ?? suspensions[1]
      el('setupCar').textContent = model.name
      draw()
    },
  }
}
