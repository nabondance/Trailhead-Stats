// The page of the configurator: its state, the example cards and the workflow.
// The cards come from the same code as the real ones.
import { artDrawer } from '../src/card/backgrounds/index.js'
import { generateHtmlContent } from '../src/card/html.js'
import { getSkillThemeColors } from '../src/cardCss.js'
import { validateBranchNameField } from '../src/validators.js'
import {
  PRESETS,
  USERNAME,
  agentPrompt,
  groupOf,
  groupOfHeading,
  groupOptions,
  newFileUrl,
  newRepositoryUrl,
  parseRepository,
  presetValues,
  readParams,
  startValues,
  stepYaml,
  templateWorkflowUrl,
  toActionInputs,
  toParams,
  workflowYaml
} from './config.js'
import { $, announce, el } from './dom.js'
import { createForm } from './form.js'
import { LATEST_BADGES, loadProfile } from './profile.js'
import {
  CARD_WIDTH,
  cardFrame,
  createPictures,
  fitFrame,
  setArt
} from './pictures.js'
import { describeLink, isUseful, summarize } from './wording.js'

// What each tab gives to copy.
const TABS = {
  workflow: workflowYaml,
  step: stepYaml,
  prompt: agentPrompt
}
const MARKERS = '<!--TH_Stats:start-->\n<!--TH_Stats:end-->'
// The page colors of GitHub, behind the card.
const PAGE_COLORS = {
  light: '#ffffff',
  dimmed: '#212830',
  dark: '#0d1117',
  'high-contrast': '#010409'
}
const STAGE_MESSAGES = {
  text: 'Text: your file gets this list instead of a card.',
  output:
    'Data only: nothing is written to your file. The next steps of your workflow get the stats as JSON.'
}

const EXAMPLE_NOTE = 'Not yours: your card will have your own stats.'
const OWN = 'own'

// The text is a sample made with the site, always in the default format.
const NO_LOCALE = 'Your number and date format is not shown here.'
const stageMessage = (type, { locale }) =>
  type === 'text' && locale !== ''
    ? `${STAGE_MESSAGES.text} ${NO_LOCALE}`
    : (STAGE_MESSAGES[type] ?? '')

const data = await loadData()
if (data) start(data)
// Not reached when a module or the start itself failed.
$('unstarted').remove()

async function loadData() {
  try {
    const response = await fetch(new URL('./data.json', import.meta.url))
    if (!response.ok) throw new Error(response.status)
    return await response.json()
  } catch {
    $('failure').textContent =
      'The options could not be loaded. Check your connection, then reload the page.'
    $('failure').hidden = false
    return null
  }
}

function start({ version, options, baseInputs, profiles, text }) {
  const groups = groupOptions(options)
  const initial = startValues(options)
  const link = readParams(options, location.search)
  let values = link.values
  let tab = 'workflow'
  const darkScheme = matchMedia('(prefers-color-scheme: dark)')
  let theme = darkScheme.matches ? 'dark' : 'light'
  // Where each part of the card is, for each sheet.
  const parts = new WeakMap()

  // The profile of the user, once it is loaded.
  let own = null
  let isLoadingOwn = false

  const pictures = createPictures(profiles[0].data)
  const form = createForm({
    change: setValue,
    drawChoice,
    startColor,
    allValues: () => values
  })
  buildForm()
  buildPresets()
  buildPreview()
  buildOwnCard()
  buildPublish()
  buildViews()
  $('version').textContent = version
  const notice = describeLink(options, link)
  $('notice').replaceChildren(
    ...notice.map(part =>
      typeof part === 'string' ? part : el('code', {}, part.value)
    )
  )
  $('notice').hidden = notice.length === 0
  for (const [name, control] of form.controls) control.show(values[name])
  update()

  // State

  function setValue(name, value) {
    if (values[name] === value) return
    values = { ...values, [name]: value }
    if (name === 'dark-style') theme = 'dark'
    const { element } = form.controls.get(name)
    keepInPlace(element.closest('fieldset') ?? element, update)
    showPart(groupOf({ name }).id)
  }

  function replaceValues(next) {
    values = next
    $('groups').style.paddingTop = ''
    for (const [name, control] of form.controls) control.show(values[name])
    update()
  }

  function update() {
    keepListHeight()
    for (const group of groups) {
      if (group.id === 'you') continue
      // A part that the card does not draw has nothing to choose.
      $(`group-${group.id}`).hidden = !group.options.some(option =>
        isUseful(option, group, values)
      )
      const state = $(`state-${group.id}`)
      state.textContent = summarize(group, values, initial)
      state.classList.toggle(
        'is-changed',
        group.options.some(({ name }) => values[name] !== initial[name])
      )
      for (const option of group.options) {
        const { element, adapt } = form.controls.get(option.name)
        element.hidden = !isUseful(option, group, values)
        adapt?.(values)
      }
      for (const set of $('groups').querySelectorAll('fieldset')) {
        set.hidden = !set.querySelector('.row:not([hidden])')
      }
    }
    for (const button of $('presets').children) {
      const preset = PRESETS.find(({ id }) => id === button.dataset.preset)
      button.setAttribute(
        'aria-pressed',
        sameValues(presetValues(options, preset, values))
      )
    }
    $('reset').hidden = sameValues({ ...initial, [USERNAME]: values[USERNAME] })
    $('missing').hidden = values[USERNAME] !== ''
    $('own-load').disabled =
      isLoadingOwn || values[USERNAME] === '' || isOwnShown()
    showYaml()
    showPreview()
    pictures.refresh()
    saveLink()
  }

  // A choice can hide the ones below it. Scrolled to its end, a shorter list would
  // move under the pointer, so it only gets shorter when a part opens or closes.
  function keepListHeight() {
    $('groups').style.minHeight =
      `${$('groups').getBoundingClientRect().height}px`
  }

  // A choice can also hide some above it, and must stay under the pointer. Where
  // the page cannot scroll that far, the list keeps their place at its top.
  function keepInPlace(element, action) {
    const { top } = element.getBoundingClientRect()
    const moved = () => element.getBoundingClientRect().top - top
    action()
    const list = $('groups')
    const kept = parseFloat(list.style.paddingTop) || 0
    list.style.paddingTop = `${Math.max(0, kept - Math.max(0, moved()))}px`
    let pane = element.parentElement
    while (pane && !/auto|scroll/.test(getComputedStyle(pane).overflowY)) {
      pane = pane.parentElement
    }
    ;(pane ?? document.scrollingElement).scrollBy({
      top: moved(),
      behavior: 'instant'
    })
    const missing = -moved()
    if (missing >= 1) {
      const now = parseFloat(list.style.paddingTop)
      list.style.paddingTop = `${now + missing}px`
    }
  }

  function sameValues(other) {
    return options.every(({ name }) => other[name] === values[name])
  }

  function saveLink() {
    // Safari refuses more than 100 changes in 30 seconds.
    clearTimeout(saveLink.timer)
    saveLink.timer = setTimeout(
      () => history.replaceState(null, '', pageUrl()),
      150
    )
  }

  function pageUrl() {
    const query = toParams(options, values)
    return `${location.pathname}${query ? `?${query}` : ''}`
  }

  // Choices

  function buildForm() {
    for (const group of groups) {
      if (group.id === 'you') {
        $('profile').append(...form.rows(group))
        continue
      }
      const details = el(
        'details',
        // One part open at a time, so the list stays in view.
        { name: 'part', id: `group-${group.id}` },
        el(
          'summary',
          {},
          el('span', {}, group.title),
          el('span', { class: 'state', id: `state-${group.id}` })
        ),
        el('div', { class: 'rows' }, ...form.rows(group))
      )
      if (group.id === 'file') details.lastElementChild.append(tokenNote())
      details.addEventListener('toggle', () => {
        $('groups').style.minHeight = $('groups').style.paddingTop = ''
        if (!details.open) return
        pictures.refresh()
        details.scrollIntoView({ block: 'nearest', behavior: motion() })
        showPart(group.id, { mark: true })
      })
      $('groups').append(details)
    }
    $('groups').addEventListener('submit', event => event.preventDefault())
    $('reset').addEventListener('click', () => {
      replaceValues({ ...initial, [USERNAME]: values[USERNAME] })
      announce('Back to the default card')
    })
  }

  function drawChoice({ name }, value, kind) {
    return pictures.add(kind, () => ({
      inputs: toActionInputs(
        options,
        { ...initial, 'dark-style': values['dark-style'], [name]: value },
        baseInputs
      ),
      theme: name === 'dark-style' ? 'dark' : theme
    }))
  }

  // The color of the skills that the card has now, to start from.
  function startColor({ name }) {
    const { rank } = shownProfile().data
    const inputs = toActionInputs(options, values, baseInputs)
    const colors = getSkillThemeColors(theme, inputs.showSkillTheme, rank)
    return colors.get(name.split('-').at(-1))
  }

  function buildPresets() {
    for (const preset of PRESETS) {
      const picture = pictures.add('card', () => ({
        inputs: toActionInputs(
          options,
          presetValues(options, preset, initial),
          baseInputs
        ),
        theme
      }))
      const button = el(
        'button',
        { type: 'button', class: 'choice', 'data-preset': preset.id },
        picture,
        el('span', {}, preset.label)
      )
      button.addEventListener('click', () =>
        replaceValues(presetValues(options, preset, values))
      )
      $('presets').append(button)
    }
  }

  function openGroup(id) {
    setView('choose')
    const details = $(`group-${id}`)
    details.open = true
    details.querySelector('summary').focus({ preventScroll: true })
  }

  // Example card

  function buildPreview() {
    for (const { id, label } of profiles) {
      $('example').append(el('option', { value: id }, label))
    }
    $('example').addEventListener('change', update)
    const setTheme = value => {
      theme = value
      showPreview()
      pictures.refresh()
    }
    for (const button of $('themes').children) {
      button.addEventListener('click', () => setTheme(button.dataset.theme))
    }
    darkScheme.addEventListener('change', ({ matches }) =>
      setTheme(matches ? 'dark' : 'light')
    )
    // A click on a part of the card opens its choices. The list of the parts
    // does the same for the keyboard.
    for (const sheet of $('stage').querySelectorAll('.sheet')) {
      const mark = el('div', { class: 'mark' })
      sheet.append(mark)
      sheet.addEventListener('pointermove', event => {
        const part = partAt(sheet, event)
        sheet.classList.toggle('is-over', part !== undefined)
        if (part) placeMark(sheet, part)
      })
      sheet.addEventListener('pointerleave', () =>
        sheet.classList.remove('is-over')
      )
      sheet.addEventListener('click', event => {
        const part = partAt(sheet, event)
        if (part) openGroup(part.id)
      })
    }
    new ResizeObserver(scaleFrames).observe($('stage'))
  }

  // The text is only made for the examples.
  function shownProfile() {
    const id = $('example').value
    if (own && id === OWN && values['display-type'] === 'card') return own
    return profiles.find(profile => profile.id === id) ?? profiles[0]
  }

  function isOwnShown() {
    return own?.username === values[USERNAME] && $('example').value === OWN
  }

  function buildOwnCard() {
    const button = $('own-load')
    const load = async () => {
      const username = values[USERNAME]
      if (username === '' || button.disabled) return
      isLoadingOwn = true
      button.disabled = true
      button.textContent = 'Loading your card…'
      $('own-error').textContent = ''
      try {
        const profile = await loadProfile(username)
        // Another name was typed meanwhile: this card is not the one to show.
        if (values[USERNAME] === username) showOwn(username, profile)
      } catch ({ message }) {
        if (values[USERNAME] === username) {
          $('own-error').textContent = message
          hideOwn()
        }
      }
      isLoadingOwn = false
      button.textContent = 'Show my card'
      update()
    }
    button.addEventListener('click', load)
    const field = $(`option-${USERNAME}`)
    field.addEventListener('keydown', event => {
      if (event.key === 'Enter') load()
    })
    field.addEventListener('input', () => {
      $('own-error').textContent = ''
    })
  }

  // The card of another user is not the one that was asked for.
  function hideOwn() {
    own = null
    $('example').querySelector(`[value="${OWN}"]`)?.remove()
  }

  function showOwn(username, profile) {
    own = { username, data: profile }
    let option = $('example').querySelector(`[value="${OWN}"]`)
    if (!option) {
      option = el('option', { value: OWN })
      $('example').prepend(option)
    }
    option.textContent = username
    $('example').value = OWN
    announce('This is your card')
    if (isSmall()) setView('preview')
  }

  function previewNote(profile, inputs) {
    if (profile !== own) {
      return $('example').value === OWN
        ? 'The text is shown with example stats.'
        : EXAMPLE_NOTE
    }
    const { showBadge, showBadgeLimit } = inputs
    const drawsAll = !(showBadgeLimit > 0 && showBadgeLimit <= LATEST_BADGES)
    return ['icon', 'table', 'detail'].includes(showBadge) &&
      drawsAll &&
      profile.data.nbBadges > LATEST_BADGES
      ? `Only your latest ${LATEST_BADGES} badges are drawn here. Your card will have more.`
      : 'With the stats of this profile.'
  }

  function showPreview() {
    const type = values['display-type']
    const profile = shownProfile()
    const inputs = toActionInputs(options, values, baseInputs)
    $('example-note').textContent = previewNote(profile, inputs)
    $('stage-message').hidden = type === 'card'
    $('stage-message').textContent = stageMessage(type, values)
    $('stage').hidden = type === 'output'
    $('preview-bar').hidden = type === 'output'
    $('stage').dataset.theme = theme
    for (const button of $('themes').children) {
      button.setAttribute('aria-pressed', button.dataset.theme === theme)
    }
    for (const figure of $('stage').children) {
      const side = figure.dataset.theme
      const style = side === 'light' ? 'light' : values['dark-style']
      figure.style.setProperty('--page', PAGE_COLORS[style] ?? PAGE_COLORS.dark)
      showFrame(
        figure.querySelector('.sheet'),
        type === 'card'
          ? generateHtmlContent(profile.data, inputs, side)
          : textPage(textSample(profile), side),
        `${profile === own ? 'Your' : 'Example'} card, ${side} theme`,
        type === 'card' ? artDrawer(profile.data, inputs, side) : undefined
      )
    }
    scaleFrames()
  }

  function textSample(profile) {
    const key = text.options.map(name => values[name]).join('|')
    return text.samples[profile.id][key]
  }

  // The samples come from the action, already escaped. In Markdown, two spaces
  // before the end of a line make a line break.
  function textPage(sample, side) {
    const body =
      values['file-format'] === 'html'
        ? sample
        : sample.replaceAll('  \n', '<br>')
    return `<!doctype html><style>
      body { margin: 0; color: ${side === 'light' ? '#1f2328' : '#f0f6fc'} }
      .card { width: 800px; padding: 20px; font: 20px/1.5 Arial, sans-serif }
      ul { margin: 0 }
    </style><div class="card">${body}</div>`
  }

  // The new frame replaces the old one once it is drawn, so nothing flashes.
  function showFrame(sheet, html, title, drawArt) {
    if (sheet.dataset.html === html) {
      // Only the art may differ. The first frame is the last one added.
      setArt(sheet.querySelector('iframe'), drawArt)
      return
    }
    sheet.dataset.html = html
    const frame = cardFrame(html, title)
    setArt(frame, drawArt)
    frame.className = 'is-loading'
    frame.addEventListener('load', () => {
      // Another change came first: that frame wins.
      if (sheet.dataset.html !== html) {
        frame.remove()
        return
      }
      frame.classList.remove('is-loading')
      for (const other of sheet.querySelectorAll('iframe')) {
        if (other !== frame) other.remove()
      }
      scaleFrames()
      if (showPart.next) showPart(showPart.next)
    })
    sheet.prepend(frame)
  }

  function scaleFrames() {
    for (const sheet of $('stage').querySelectorAll('.sheet')) {
      const frame = sheet.querySelector('iframe:not(.is-loading)')
      // Nothing has a size while it is not shown.
      if (!frame || sheet.clientWidth === 0) continue
      const card = fitFrame(frame)
      const scale = sheet.clientWidth / CARD_WIDTH
      sheet.style.setProperty('--scale', scale)
      sheet.style.height = `${frame.height * scale}px`
      // A part without any choice for this card cannot be opened.
      parts.set(
        sheet,
        findParts(card, scale).filter(({ id }) => !$(`group-${id}`).hidden)
      )
    }
  }

  function partAt(sheet, { clientY }) {
    const y = clientY - sheet.getBoundingClientRect().top
    return parts.get(sheet)?.find(({ top, bottom }) => y >= top && y < bottom)
  }

  function placeMark(sheet, { top, bottom }) {
    const { style } = sheet.querySelector('.mark')
    style.top = `${top}px`
    style.height = `${bottom - top}px`
  }

  // Brings a part of the card into view, once the card is drawn.
  function showPart(id, { mark = false } = {}) {
    const loading = $('stage').querySelector('.is-loading')
    showPart.next = loading ? id : null
    if (loading) return
    for (const sheet of $('stage').querySelectorAll('.sheet')) {
      const part = parts.get(sheet)?.find(item => item.id === id)
      if (!part || sheet.clientWidth === 0) continue
      if (mark) {
        placeMark(sheet, part)
        sheet.classList.add('is-marked')
        setTimeout(() => sheet.classList.remove('is-marked'), 900)
      }
      // Both are only shown together where the card scrolls on its own.
      const pane = $('preview')
      const start =
        pane.getBoundingClientRect().top + $('preview-bar').offsetHeight
      const top = sheet.getBoundingClientRect().top + part.top - start
      const height = Math.min(part.bottom - part.top, pane.clientHeight / 2)
      const room = pane.clientHeight - $('preview-bar').offsetHeight
      if (top < 0 || top + height > room) {
        pane.scrollBy({ top: top - 24, behavior: motion() })
      }
      // Side by side, both cards have the same parts at the same height.
      return
    }
  }

  // Workflow

  function tabText() {
    return TABS[tab](options, values, version)
  }

  function showYaml() {
    $('yaml').firstElementChild.replaceChildren(
      ...(tab === 'prompt'
        ? [tabText().trimEnd()]
        : tabText().trimEnd().split('\n').flatMap(highlight))
    )
    $('display-file').textContent = values['display-file']
    $('markers').hidden = values['display-type'] === 'output'
  }

  function tabButtons() {
    return Object.keys(TABS).map(name => $(`tab-${name}`))
  }

  function selectTab(selected) {
    tab = selected.id.replace('tab-', '')
    for (const item of tabButtons()) {
      item.setAttribute('aria-selected', item === selected)
      item.tabIndex = item === selected ? 0 : -1
    }
    $('yaml').setAttribute('aria-labelledby', selected.id)
    showYaml()
  }

  function buildPublish() {
    const tabs = tabButtons()
    for (const [index, item] of tabs.entries()) {
      item.addEventListener('click', () => selectTab(item))
      item.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
        const step = event.key === 'ArrowRight' ? 1 : -1
        const other = tabs.at((index + step) % tabs.length)
        selectTab(other)
        other.focus()
      })
    }
    // For a workflow that exists already.
    $('show-step').addEventListener('click', () => {
      selectTab($('tab-step'))
      $('tab-step').focus()
    })
    const markers = $('markers').querySelector('pre code')
    markers.textContent = MARKERS
    $('copy-yaml').addEventListener('click', () => copy(tabText(), $('yaml')))
    // The tab shows what was copied.
    $('copy-prompt').addEventListener('click', () => {
      selectTab($('tab-prompt'))
      copy(tabText(), $('yaml'))
    })
    $('copy-markers').addEventListener('click', () => copy(MARKERS, markers))
    $('copy-link').addEventListener('click', () => {
      copy(new URL(pageUrl(), location.href).href)
    })
    $('missing-fix').addEventListener('click', () => {
      setView('choose')
      $(`option-${USERNAME}`).focus()
    })
    $('github').addEventListener('submit', openGitHub)
    // The link is for the repository of the last click.
    $('github').addEventListener('input', () => {
      $('workflow-file').hidden = true
    })
  }

  // Each button of the form opens its own page of GitHub.
  async function openGitHub(event) {
    event.preventDefault()
    const action = event.submitter?.value
    const repository = parseRepository($('repository').value)
    const branch = $('repository-branch').value.trim() || 'main'
    const fail = (input, message) => {
      $('repository-error').textContent = message
      input.setAttribute('aria-invalid', 'true')
      input.focus()
    }
    $('repository').removeAttribute('aria-invalid')
    $('repository-branch').removeAttribute('aria-invalid')
    if (!repository) {
      fail(
        $('repository'),
        'Enter your GitHub username, or a repository like octocat/my-site.'
      )
      return
    }
    try {
      validateBranchNameField(branch, 'branch')
    } catch {
      fail($('repository-branch'), 'Enter the name of a branch, like main.')
      return
    }
    $('repository-error').textContent = ''
    const open = url => window.open(url, '_blank', 'noopener')
    if (action === 'create') {
      open(newRepositoryUrl(repository))
      return
    }
    const workflow = workflowYaml(options, values, version)
    if (action !== 'replace') {
      open(newFileUrl(repository, branch, workflow))
      return
    }
    // The browser can refuse the copy, or block the new page without telling
    // this one. The link always works.
    const url = templateWorkflowUrl(repository, branch)
    $('workflow-file').querySelector('a').href = url
    $('workflow-file').hidden = false
    // The tab shows what was copied. Without a copy, there is nothing to paste.
    selectTab($('tab-workflow'))
    if (await copy(workflow, $('yaml'))) open(url)
  }

  // On a small screen, one section at a time, each at its own scroll position.
  function setView(view) {
    const { dataset } = document.body
    if (dataset.view === view) return
    setView.positions = { ...setView.positions, [dataset.view]: scrollY }
    dataset.view = view
    for (const button of $('views').children) {
      button.setAttribute('aria-pressed', button.dataset.view === view)
    }
    // On a large screen, everything is shown and there is nothing to restore.
    if (!isSmall()) return
    scrollTo({ top: setView.positions[view] ?? 0, behavior: 'instant' })
    pictures.refresh()
  }

  function buildViews() {
    for (const button of $('views').children) {
      button.addEventListener('click', () => setView(button.dataset.view))
    }
  }
}

// Whether the text is in the clipboard.
async function copy(content, source) {
  try {
    await navigator.clipboard.writeText(content)
    announce('Copied')
    return true
  } catch {
    if (source) getSelection().selectAllChildren(source)
    announce(
      source
        ? 'Your browser blocked the copy. The text is selected: copy it with the keyboard.'
        : 'Your browser blocked the copy. Copy the address of this page instead.'
    )
    return false
  }
}

// The parts of the card, top to bottom, with their place in the page. The top
// of the card is about the rank. After it, a heading starts each part.
function findParts(card, scale) {
  const found = []
  let id
  for (const element of card.querySelectorAll(
    ':scope > :not(.card-content, .compact-content, style), .card-content > *, .compact-line'
  )) {
    id =
      element.parentElement === card
        ? 'rank'
        : (groupOfHeading(element.textContent) ?? id)
    if (!id) continue
    const box = element.getBoundingClientRect()
    const top = box.top * scale
    const last = found.at(-1)
    // No gap: a part goes on until the next one.
    if (last) last.bottom = Math.max(last.bottom, top)
    if (last?.id !== id) found.push({ id, top, bottom: top })
    found.at(-1).bottom = box.bottom * scale
  }
  return found
}

function tokenNote() {
  return el(
    'p',
    { class: 'help' },
    'To push to a protected branch, add ',
    el('code', {}, 'token: ${{ secrets.YOUR_SECRET }}'),
    ' to the step yourself. A secret must never be in a link.'
  )
}

const isSmall = () => getComputedStyle($('views')).display !== 'none'

const motion = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'

// One line of YAML, with its key and its comment in their own color. A value
// is quoted, so a # followed by a quote is not a comment.
function highlight(line) {
  const [, indent, key, rest] = /^(\s*(?:- )?)([\w-]+:)?(.*)$/.exec(line)
  const comment = / # [^']*$/.exec(rest)?.[0] ?? ''
  return [
    indent,
    el('span', { class: 'yaml-key' }, key ?? ''),
    rest.slice(0, rest.length - comment.length),
    el('span', { class: 'yaml-comment' }, comment),
    '\n'
  ]
}
