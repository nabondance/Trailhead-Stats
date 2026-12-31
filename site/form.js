// The controls. Each one is built from its option, so a new input of action.yml
// gets one by itself.
import { isCompact } from '../src/inputRules.js'
import { USERNAME, cleanValue } from './config.js'
import { announce, el, svg } from './dom.js'
import { sketch } from './pictures.js'
import {
  describeOption,
  isOnOff,
  isUsefulChoice,
  valueLabel
} from './wording.js'

// `change(name, value)` is called with valid values only. `drawChoice(option,
// value, kind)` gives the picture of a value, and `startColor(option)` the color
// to start from. `allValues()` gives the current values.
function createForm({ change, drawChoice, startColor, allValues }) {
  const controls = new Map()

  function row(option, title) {
    const id = `option-${option.name}`
    const { label, help } = describeOption(option)
    const context = {
      option,
      id,
      title,
      label: el('span', { class: 'label', title: option.name }, label),
      help: help
        ? el('p', { class: 'help', id: `${id}-help` }, help)
        : undefined
    }
    const element = el('div', { class: 'row' }, ...builder(option)(context))
    controls.get(option.name).element = element
    return element
  }

  function builder(option) {
    if (isOnOff(option)) return checkbox
    if (option.choices) {
      return describeOption(option).inCompact ? choiceOrBox : choice
    }
    const { items, menu: values, quick } = describeOption(option)
    if (items) return sortedList
    if (values) return menu
    return quick ? quickPicks : field
  }

  function checkbox({ option, id, label, help }) {
    const [on, off] =
      option.kind === 'boolean' ? ['true', 'false'] : ['visible', 'hidden']
    const input = el('input', {
      type: 'checkbox',
      id,
      'aria-describedby': help?.id
    })
    input.addEventListener('change', () =>
      change(option.name, input.checked ? on : off)
    )
    register(option, value => {
      input.checked = value === on
    })
    return [el('label', { class: 'check' }, input, label), help]
  }

  function choice(context) {
    const { option, id, title, label, help } = context
    const { picture } = describeOption(option)
    if (!picture && option.choices.length > 5) return menu(context)
    const tiles = option.choices.map(value => {
      const input = el('input', { type: 'radio', name: option.name, value })
      input.addEventListener('change', () => change(option.name, value))
      const image =
        picture === 'display'
          ? sketch(option, value)
          : picture && drawChoice(option, value, picture)
      return {
        value,
        input,
        tile: el(
          'label',
          { class: 'choice', 'data-value': value },
          input,
          image,
          el('span', {}, valueLabel(option, value))
        )
      }
    })
    register(option, value => {
      for (const { input } of tiles) input.checked = input.value === value
    })
    // A choice that does nothing now is left out, and the default one, which
    // gives the same card, is ticked for it.
    controls.get(option.name).adapt = values => {
      const current = values[option.name]
      const isUseful = value => isUsefulChoice(option, value, values)
      const ticked = isUseful(current) ? current : option.default
      for (const { value, input, tile } of tiles) {
        tile.hidden = !isUseful(value)
        input.checked = value === ticked
      }
    }
    return [
      label,
      el(
        'div',
        {
          id,
          class: picture ? `choices choices-${picture}` : 'choices',
          role: 'radiogroup',
          'aria-label': `${title}: ${label.textContent}`,
          'aria-describedby': help?.id
        },
        ...tiles.map(({ tile }) => tile)
      ),
      help
    ]
  }

  // The compact card only shows or hides these. The box replaces the choices
  // there, and gives back the display that it hid.
  function choiceOrBox(context) {
    const { option, id } = context
    const { inCompact } = describeOption(option)
    const choices = choice(context).filter(Boolean)
    const { show, adapt } = controls.get(option.name)
    const input = el('input', { type: 'checkbox', id: `${id}-shown` })
    const box = el(
      'label',
      { class: 'check' },
      input,
      el('span', { class: 'label', title: option.name }, inCompact)
    )
    let shown = option.default
    input.addEventListener('change', () => {
      const value = input.checked ? shown : 'hidden'
      show(value)
      change(option.name, value)
    })
    register(option, show)
    controls.get(option.name).adapt = values => {
      adapt(values)
      const isBox = isCompact(values)
      box.hidden = !isBox
      for (const element of choices) element.hidden = isBox
      input.checked = values[option.name] !== 'hidden'
      if (input.checked) shown = values[option.name]
    }
    return [box, ...choices]
  }

  function menu({ option, id, label, help }) {
    const item = value => {
      const element = el('option', {}, valueLabel(option, value))
      // `el` leaves an empty attribute out, and the value would be the text.
      element.value = value
      return element
    }
    const select = el(
      'select',
      { id, 'aria-describedby': help?.id },
      ...(option.choices?.map(item) ?? languages(option, item))
    )
    select.addEventListener('change', () => change(option.name, select.value))
    register(option, value => {
      select.value = value
      // A link can have any valid value.
      if (select.value !== value) {
        select.append(item(value))
        select.value = value
      }
    })
    return [el('label', { for: id }, label), select, help]
  }

  // The languages of the browser first, then the others by name.
  function languages(option, item) {
    const { menu: values } = describeOption(option)
    // Without the ones that this browser cannot show on the example card.
    const known = list =>
      list.flatMap(value => {
        try {
          return [cleanValue(option, value)]
        } catch {
          return []
        }
      })
    const own = known(navigator.languages)
    const group = (title, list) =>
      list.length > 0
        ? [el('optgroup', { label: title }, ...list.map(item))]
        : []
    const byName = known(values)
      .filter(value => !own.includes(value))
      .sort((a, b) =>
        valueLabel(option, a).localeCompare(valueLabel(option, b), 'en')
      )
    return [
      item(''),
      ...group('Your languages', [...new Set(own)]),
      ...group('Others', byName)
    ]
  }

  // The names to show are ticked, and their order is the one of the rows. A row
  // only moves with its arrows, so nothing jumps under the pointer.
  function sortedList({ option, id, title, label, help }) {
    const { items } = describeOption(option)
    const list = el('ol', {
      id,
      class: 'sorted',
      'aria-label': `${title}: ${label.textContent}`,
      'aria-describedby': help?.id
    })
    const status = el('span', { class: 'sr-only', role: 'status' })
    const rows = new Map(items.map(name => [name, sortedRow(name)]))
    let order = items

    function sortedRow(name) {
      const text = valueLabel(option, name)
      const input = el('input', { type: 'checkbox' })
      const arrow = (step, words) => {
        const button = el(
          'button',
          {
            type: 'button',
            class: 'arrow',
            'aria-label': `Move ${text} ${words}`
          },
          svg(
            'svg',
            { viewBox: '0 0 16 16', 'aria-hidden': 'true' },
            svg('path', {
              d: step < 0 ? 'M3.5 10 8 5.5l4.5 4.5' : 'M3.5 6 8 10.5 12.5 6'
            })
          )
        )
        button.addEventListener('click', () => move(name, step))
        return button
      }
      const up = arrow(-1, 'up')
      const down = arrow(1, 'down')
      input.addEventListener('change', () => {
        if (shown().length === 0) {
          input.checked = true
          announce('Keep at least one')
          return
        }
        save()
      })
      const element = el(
        'li',
        {},
        el('label', { class: 'check' }, input, el('span', {}, text)),
        up,
        down
      )
      return { element, input, up, down, text }
    }

    const shown = () => order.filter(name => rows.get(name).input.checked)

    function move(name, step) {
      const names = shown()
      const position = names.indexOf(name) + step
      const next = order.filter(item => item !== name)
      next.splice(next.indexOf(names[position]) + (step > 0 ? 1 : 0), 0, name)
      order = next
      save()
      // The row was taken out of the page to move.
      const { up, down, text } = rows.get(name)
      const [same, other] = step < 0 ? [up, down] : [down, up]
      ;(same.disabled ? other : same).focus()
      status.textContent = `${text}: ${position + 1} of ${names.length}`
    }

    function save() {
      draw()
      change(option.name, shown().join(','))
    }

    function draw() {
      const names = shown()
      for (const [name, { up, down }] of rows) {
        up.hidden = down.hidden = !names.includes(name)
        up.disabled = names[0] === name
        down.disabled = names.at(-1) === name
      }
      const elements = order.map(name => rows.get(name).element)
      // Nothing moves, and nothing loses the focus, when the order is the same.
      if (elements.some((element, index) => list.children[index] !== element)) {
        list.replaceChildren(...elements)
      }
    }

    register(option, value => {
      const names = value.split(',')
      order = [...names, ...items.filter(name => !names.includes(name))]
      for (const [name, { input }] of rows) input.checked = names.includes(name)
      draw()
    })
    return [label, list, help, status]
  }

  // The usual numbers are one click away, and the field is there for the others.
  function quickPicks(context) {
    const { option, title, label, help } = context
    const { quick } = describeOption(option)
    const name = label.textContent
    const [fieldLabel, input, , error] = field({
      ...context,
      label: el('span', {}, `${title}: ${name}, another number`),
      help: undefined
    })
    fieldLabel.classList.add('sr-only')
    const { show } = controls.get(option.name)
    const other = el('input', { type: 'radio', name: option.name })
    const custom = el('div', { class: 'row' }, fieldLabel, input, error)
    const radios = quick.map(value => {
      const radio = el('input', { type: 'radio', name: option.name })
      radio.addEventListener('change', () => {
        showValue(value)
        change(option.name, value)
      })
      return { value, radio }
    })
    const otherChoice = el(
      'label',
      { class: 'choice' },
      other,
      el('span', {}, 'Other')
    )
    other.addEventListener('change', () => {
      custom.hidden = false
      // A number field is empty for `none`, and would suggest the default.
      if (input.value === '' && option.default) {
        input.value = option.default
        change(option.name, option.default)
      }
    })
    // Not with the arrow keys, which go through the choices. The browser gives
    // the focus to the button after the click.
    otherChoice.addEventListener('click', ({ detail }) => {
      if (detail > 0) setTimeout(() => input.select())
    })

    function showValue(value) {
      for (const item of radios) item.radio.checked = item.value === value
      other.checked = !quick.includes(value)
      custom.hidden = !other.checked
      show(value)
    }

    register(option, showValue)
    return [
      label,
      el(
        'div',
        {
          class: 'choices',
          role: 'radiogroup',
          'aria-label': `${title}: ${name}`,
          'aria-describedby': help?.id
        },
        ...radios.map(({ value, radio }) =>
          el(
            'label',
            { class: 'choice' },
            radio,
            el('span', {}, valueLabel(option, value))
          )
        ),
        otherChoice
      ),
      custom,
      help
    ]
  }

  // A value the action would refuse is explained and stays out of the YAML.
  function field({ option, id, title, label, help }) {
    const error = el('p', { class: 'error', id: `${id}-error`, role: 'alert' })
    const whole = option.kind === 'integer'
    const input = el('input', {
      type: whole ? 'number' : 'text',
      id,
      min: option.min,
      step: whole ? 1 : undefined,
      inputmode: whole ? 'numeric' : undefined,
      placeholder: placeholder(option),
      autocapitalize: 'none',
      spellcheck: 'false',
      'aria-describedby': [help?.id, error.id].filter(Boolean).join(' ')
    })
    const picker =
      option.kind === 'color'
        ? el('input', {
            type: 'color',
            'aria-label': `${title}: pick the color for ${label.textContent}`
          })
        : undefined
    const showError = message => {
      error.textContent = message
      input.setAttribute('aria-invalid', message !== '')
    }
    const read = () => {
      // A number field gives an empty value for a text it cannot read.
      if (input.validity.badInput) throw new Error('Use a whole number.')
      return cleanValue(option, input.value, allValues())
    }
    const accept = value => {
      showError('')
      if (picker) showPicker(picker, value)
      change(option.name, value)
    }
    input.addEventListener('input', () => {
      try {
        accept(read())
      } catch {
        // Still typing: the message comes when the field is left.
        change(option.name, option.default)
      }
    })
    input.addEventListener('change', () => {
      try {
        input.value = read()
        showError('')
      } catch ({ message }) {
        showError(message)
      }
    })
    picker?.addEventListener('input', () => {
      input.value = picker.value
      accept(picker.value)
    })
    register(option, value => {
      input.value = value
      showError('')
      if (picker) showPicker(picker, value)
    })
    return [
      el('label', { for: id }, label),
      picker ? el('div', { class: 'color' }, picker, input) : input,
      help,
      error
    ]
  }

  function register({ name }, show) {
    controls.set(name, { show })
  }

  // The three colors only work together. The box fills them all, with the colors of
  // the card, so there is never one missing.
  function colorSet({ title, help }, options, line) {
    const input = el('input', { type: 'checkbox' })
    const note = el('p', { class: 'help' }, help)
    const toggle = () => {
      line.hidden = note.hidden = !input.checked
    }
    input.addEventListener('change', () => {
      const isOn = input.checked
      for (const option of options) {
        const value = isOn ? startColor(option) : option.default
        controls.get(option.name).show(value)
        change(option.name, value)
      }
      if (isOn) note.scrollIntoView({ block: 'nearest' })
    })
    for (const option of options) {
      const control = controls.get(option.name)
      const { show } = control
      control.show = value => {
        show(value)
        control.value = value
        input.checked = options.some(({ name }) => controls.get(name).value)
        toggle()
      }
    }
    return el(
      'fieldset',
      {},
      el('legend', { class: 'sr-only' }, title),
      el('label', { class: 'check' }, input, el('span', {}, title)),
      line,
      note
    )
  }

  // Options of the same set, like the three colors, share a line.
  function rows({ title, options }) {
    const result = []
    const sets = new Map()
    for (const option of options) {
      const { set } = describeOption(option)
      const element = row(option, title)
      if (!set) {
        result.push(element)
        continue
      }
      if (!sets.has(set)) {
        sets.set(set, { line: el('div', { class: 'set-line' }), members: [] })
        // Its place among the others.
        result.push(set)
      }
      sets.get(set).line.append(element)
      sets.get(set).members.push(option)
    }
    return result.map(item =>
      sets.has(item)
        ? colorSet(item, sets.get(item).members, sets.get(item).line)
        : item
    )
  }

  return { controls, row, rows }
}

// The color field only takes six digits, and is never empty.
function showPicker(picker, value) {
  const digits = value.slice(1)
  picker.value =
    digits.length === 3
      ? `#${digits.replace(/./g, '$&$&')}`
      : value || '#888888'
  picker.classList.toggle('is-empty', value === '')
}

function placeholder(option) {
  if (option.name === USERNAME) return 'your_trailhead_username'
  if (option.kind === 'color') return 'None'
  return option.default || describeOption(option).empty
}

export { createForm }
