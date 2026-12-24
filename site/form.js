// The controls. Each one is built from its option, so a new input of action.yml
// gets one by itself.
import { USERNAME, cleanValue } from './config.js'
import { el } from './dom.js'
import { sketch } from './pictures.js'
import { describeOption, isOnOff, valueLabel } from './wording.js'

// `change(name, value)` is called with valid values only. `drawChoice(option,
// value, kind)` gives the picture of a value.
function createForm({ change, drawChoice }) {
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
    const build = isOnOff(option) ? checkbox : option.choices ? choice : field
    const element = el('div', { class: 'row' }, ...build(context))
    controls.get(option.name).element = element
    return element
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

  function menu({ option, id, label, help }) {
    const select = el(
      'select',
      { id, 'aria-describedby': help?.id },
      ...option.choices.map(value =>
        el('option', { value }, valueLabel(option, value))
      )
    )
    select.addEventListener('change', () => change(option.name, select.value))
    register(option, value => {
      select.value = value
    })
    return [el('label', { for: id }, label), select, help]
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
      return cleanValue(option, input.value)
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
        const line = el('div', { class: 'set-line' })
        sets.set(set, line)
        result.push(
          el(
            'fieldset',
            {},
            el('legend', { class: 'label' }, set.title),
            line,
            el('p', { class: 'help' }, set.help)
          )
        )
      }
      sets.get(set).append(element)
    }
    return result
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
