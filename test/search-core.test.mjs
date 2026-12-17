import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

function loadInternals() {
  let definition = null
  const registry = new Map()
  class FakeHighlight extends Set {}
  const CSSStub = { highlights: registry }
  const ReactStub = {
    createElement() {},
    useEffect() {},
    useRef() {},
    useState() {},
  }
  const context = {
    window: {
      __ModuleLoader__: {
        load(value) {
          definition = value
        },
      },
    },
    navigator: { platform: 'Win32' },
    CSS: CSSStub,
    Highlight: FakeHighlight,
    console,
  }
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  vm.runInNewContext(source, context, { filename: 'client.js' })
  assert.ok(definition, 'client module registers itself with the module loader')
  assert.equal(definition.id, '@local/dsh-search')
  const plugin = definition.factory((name) => {
    assert.equal(name, 'react')
    return ReactStub
  })
  return { plugin, internals: plugin._internals, registry }
}

const { plugin, internals, registry } = loadInternals()
const plain = (value) => JSON.parse(JSON.stringify(value))

test('client module exports the expected plugin registration and update API', () => {
  assert.deepEqual(Array.from(plugin.inject), ['slots', 'locale'])
  assert.equal(typeof plugin.apply, 'function')
  assert.equal(typeof internals.buildDocumentIndex, 'function')
  assert.equal(typeof internals.hasHighlightSupport, 'function')
})

test('normalizeQuery trims, collapses whitespace, and ignores case', () => {
  assert.equal(internals.normalizeQuery('  Git\n\tHub   COM  '), 'git hub com')
  assert.equal(internals.normalizeQuery('在\u3000页面中  查找'), '在 页面中 查找')
  assert.equal(internals.normalizeQuery(null), '')
  assert.equal(internals.normalizeQuery('   '), '')
  assert.equal(internals.cleanSelectionText('  Selected\n  text\there  '), 'Selected text here')
})

test('matches inline text across separate DOM text nodes', () => {
  const a = { node: 'a' }
  const b = { node: 'b' }
  const builder = internals.createIndexBuilder()
  builder.appendText(a, '本机连不上 Git')
  builder.appendText(b, 'Hub.com 了')
  const index = builder.finish()
  assert.equal(index.text, '本机连不上 github.com 了')
  const matches = internals.findInIndex(index, 'GITHUB.COM')
  assert.equal(matches.length, 1)
  assert.equal(matches[0].startUnit.node, a)
  assert.equal(matches[0].startUnit.offset, 6)
  assert.equal(matches[0].endUnit.node, b)
  assert.equal(matches[0].endUnit.offset, 6)
  assert.equal(matches[0].start, 6)
  assert.equal(matches[0].end, 16)
})

test('block boundaries become a searchable space, not a concatenation', () => {
  const a = { node: 'a' }
  const b = { node: 'b' }
  const builder = internals.createIndexBuilder()
  builder.appendText(a, 'Alpha')
  builder.addBoundary()
  builder.appendText(b, 'Beta')
  const index = builder.finish()
  assert.equal(index.text, 'alpha beta')
  assert.equal(internals.findInIndex(index, 'alphabeta').length, 0)
  const matches = internals.findInIndex(index, 'alpha beta')
  assert.equal(matches.length, 1)
  assert.equal(matches[0].startUnit.node, a)
  assert.equal(matches[0].startUnit.offset, 0)
  assert.equal(matches[0].endUnit.node, b)
  assert.equal(matches[0].endUnit.offset, 3)
})

test('collapses source whitespace and maps each match back to original offsets', () => {
  const node = { node: 'text' }
  const raw = 'foo   bar\n baz'
  const builder = internals.createIndexBuilder()
  builder.appendText(node, raw)
  const index = builder.finish()
  assert.equal(index.text, 'foo bar baz')
  const first = internals.findInIndex(index, 'foo bar')[0]
  assert.equal(raw.slice(first.startUnit.offset, first.endUnit.offset + 1), 'foo   bar')
  const second = internals.findInIndex(index, 'bar BAZ')[0]
  assert.equal(raw.slice(second.startUnit.offset, second.endUnit.offset + 1), 'bar\n baz')
})

test('finds non-overlapping matches and preserves UTF-16 offsets', () => {
  const node = { node: 'text' }
  const builder = internals.createIndexBuilder()
  builder.appendText(node, 'aaaa 😀 GitHub github')
  const index = builder.finish()
  const pairs = internals.findInIndex(index, 'aa')
  assert.equal(pairs.length, 2)
  assert.deepEqual(Array.from(pairs, (match) => match.startUnit.offset), [0, 2])
  const github = internals.findInIndex(index, 'github')
  assert.equal(github.length, 2)
  assert.deepEqual(Array.from(github, (match) => match.startUnit.offset), [8, 15])
  assert.equal(index.text.slice(github[1].start, github[1].end), 'github')
})

test('empty or whitespace-only queries and missing text return no matches', () => {
  const builder = internals.createIndexBuilder()
  builder.appendText({ node: 'a' }, 'some text')
  const index = builder.finish()
  assert.equal(internals.findInIndex(index, '').length, 0)
  assert.equal(internals.findInIndex(index, '   \n\t').length, 0)
  assert.equal(internals.findInIndex(index, 'absent').length, 0)
  assert.equal(internals.findInIndex({ text: '', units: [] }, 'x').length, 0)
  assert.equal(internals.findInIndex(null, 'x').length, 0)
})

function fakeText(value) {
  return { nodeType: 3, nodeValue: value, parentElement: null, nextSibling: null }
}

function fakeElement(tag, options = {}) {
  const attrs = options.attrs || {}
  const defaults = tag.toLowerCase() === 'span' || tag.toLowerCase() === 'strong' || tag.toLowerCase() === 'a'
    ? 'inline'
    : 'block'
  const el = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    ownerDocument: null,
    parentElement: null,
    hidden: Boolean(options.hidden),
    _visible: options.visible !== false,
    _attrs: attrs,
    _style: { display: options.display || defaults, visibility: 'visible', contentVisibility: 'visible', ...(options.style || {}) },
    hasAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this._attrs, name)
    },
    getAttribute(name) {
      return this.hasAttribute(name) ? this._attrs[name] : null
    },
    checkVisibility() {
      // Chromium reports no box for display:contents, even though its children render.
      if (this._style.display === 'contents') return false
      return this._visible
    },
  }
  el.childNodes = options.children || []
  el.firstChild = el.childNodes[0] || null
  el.childNodes.forEach((child, index) => {
    child.parentElement = el
    child.nextSibling = el.childNodes[index + 1] || null
  })
  return el
}

function fakeTree() {
  const view = {
    getComputedStyle(el) {
      return el._style
    },
  }
  const doc = { defaultView: view }
  function attach(el) {
    el.ownerDocument = doc
    for (const child of el.childNodes) {
      child.ownerDocument = doc
      if (child.childNodes) attach(child)
    }
    return el
  }
  return { doc, attach }
}

test('collector skips hidden, screen-reader-only, find UI, form and non-rendered tags while keeping visible aria-hidden text', () => {
  const { doc, attach } = fakeTree()
  const root = attach(
    fakeElement('div', {
      children: [
        fakeElement('p', { children: [fakeText('Visible '), fakeElement('strong', { children: [fakeText('Git')] }), fakeElement('span', { children: [fakeText('Hub')] })] }),
        fakeElement('p', { display: 'none', children: [fakeText('HiddenByStyle')] }),
        fakeElement('p', { attrs: { 'aria-hidden': 'true' }, children: [fakeText('AriaOnly')] }),
        fakeElement('p', { visible: false, children: [fakeText('HiddenByCheck')] }),
        fakeElement('div', { attrs: { 'data-dsh-page-find': 'bar' }, children: [fakeText('FindBarText')] }),
        fakeElement('input', { children: [fakeText('InputText')] }),
        fakeElement('script', { children: [fakeText('ScriptText')] }),
        fakeElement('span', { style: { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)' }, children: [fakeText('ScreenReaderOnly')] }),
        fakeElement('p', { children: [fakeText('After')] }),
      ],
    }),
  )
  const index = internals.buildDocumentIndex(root)
  assert.equal(index.text, 'visible github ariaonly after')
  assert.equal(internals.findInIndex(index, 'GITHUB').length, 1)
  assert.equal(internals.findInIndex(index, 'AriaOnly').length, 1)
  assert.equal(internals.findInIndex(index, 'HiddenByStyle').length, 0)
  assert.equal(internals.findInIndex(index, 'FindBarText').length, 0)
  assert.equal(internals.findInIndex(index, 'ScriptText').length, 0)
  assert.equal(internals.findInIndex(index, 'ScreenReaderOnly').length, 0)
  assert.equal(doc.defaultView.getComputedStyle(root).display, 'block')
})

test('collector includes folded hidden=until-found content for browser-style find', () => {
  const { doc, attach } = fakeTree()
  const foldedText = fakeText('Folded reasoning phrase')
  const foldedInner = fakeElement('p', { children: [foldedText] })
  const folded = fakeElement('div', {
    attrs: { hidden: 'until-found' },
    hidden: true,
    visible: false,
    display: 'block',
    children: [foldedInner],
  })
  const ordinaryHidden = fakeElement('div', { hidden: true, attrs: { hidden: '' }, children: [fakeText('OrdinaryHidden')] })
  const root = attach(
    fakeElement('div', {
      children: [
        fakeElement('p', { children: [fakeText('Visible first')] }),
        folded,
        ordinaryHidden,
        fakeElement('p', { children: [fakeText('Visible after')] }),
      ],
    }),
  )
  doc.documentElement = root
  const index = internals.buildDocumentIndex(root)
  assert.equal(index.text, 'visible first folded reasoning phrase visible after')
  const found = internals.findInIndex(index, 'folded reasoning phrase')
  assert.equal(found.length, 1)
  assert.equal(found[0].startUnit.node, foldedText)
  assert.equal(internals.findInIndex(index, 'OrdinaryHidden').length, 0)
  const hiddenAncestors = internals.findSearchableHiddenAncestors({ startContainer: foldedText }, doc)
  assert.equal(hiddenAncestors.length, 1)
  assert.equal(hiddenAncestors[0], folded)
})

test('collector traverses display:contents slot wrappers whose own checkVisibility is false', () => {
  const { attach } = fakeTree()
  const slotWrapper = fakeElement('div', {
    display: 'contents',
    visible: false,
    attrs: { 'data-slot': 'root' },
    children: [
      fakeElement('div', {
        children: [
          fakeElement('p', { children: [fakeText('Content inside a slot wrapper')] }),
        ],
      }),
    ],
  })
  const root = attach(fakeElement('div', { children: [slotWrapper] }))
  const index = internals.buildDocumentIndex(root)
  assert.equal(slotWrapper.checkVisibility(), false)
  assert.equal(index.text, 'content inside a slot wrapper')
  assert.equal(internals.findInIndex(index, 'inside a slot wrapper').length, 1)
})

test('collector treats BR and block containers as boundaries but keeps inline-block contiguous', () => {
  const { attach } = fakeTree()
  const root = attach(
    fakeElement('div', {
      children: [
        fakeElement('p', { children: [fakeText('one'), fakeElement('br'), fakeText('two')] }),
        fakeElement('p', { children: [fakeText('three')] }),
        fakeElement('div', { children: [fakeText('four')], display: 'inline-block' }),
        fakeElement('span', { children: [fakeText('five')] }),
      ],
    }),
  )
  const index = internals.buildDocumentIndex(root)
  assert.equal(index.text, 'one two three fourfive')
  assert.equal(internals.findInIndex(index, 'one two three').length, 1)
  assert.equal(internals.findInIndex(index, 'fourfive').length, 1)
})

test('custom highlight registry names are stable and private', () => {
  assert.deepEqual(plain(internals.highlightNames), {
    all: 'dsh-page-find-match',
    current: 'dsh-page-find-current',
  })
  assert.match(internals.blockedTarget, /\.cm-editor/)
  assert.match(internals.blockedTarget, /\.xterm/)
})

test('the current match uses its own highlight set, separate from every other match', () => {
  const ranges = [{ id: 'first' }, { id: 'fifth' }, { id: 'last' }]
  const current = internals.partitionHighlights(ranges, 1)
  assert.deepEqual(Array.from(current.others, (range) => range.id), ['first', 'last'])
  assert.equal(current.active, ranges[1])
  assert.equal(Array.from(current.others).includes(current.active), false)

  const none = internals.partitionHighlights(ranges, -1)
  assert.deepEqual(Array.from(none.others, (range) => range.id), ['first', 'fifth', 'last'])
  assert.equal(none.active, null)
})

test('publishes both disjoint highlight sets through the real browser CSS registry', () => {
  assert.equal(internals.hasHighlightSupport(), true)
  const ranges = [{ id: 'first' }, { id: 'fifth' }, { id: 'last' }]
  registry.clear()

  internals.publishHighlights(ranges, 1)
  const all = registry.get('dsh-page-find-match')
  const active = registry.get('dsh-page-find-current')
  assert.ok(all, 'all non-current matches are registered under the match highlight name')
  assert.ok(active, 'the current match is registered under its own highlight name')
  assert.equal(all.size, 2)
  assert.deepEqual(Array.from(all, (range) => range.id), ['first', 'last'])
  assert.equal(active.size, 1)
  assert.deepEqual(Array.from(active, (range) => range.id), ['fifth'])

  internals.publishHighlights(ranges, -1)
  assert.deepEqual(Array.from(registry.get('dsh-page-find-match'), (range) => range.id), ['first', 'fifth', 'last'])
  assert.equal(registry.has('dsh-page-find-current'), false)

  internals.publishHighlights([], -1)
  assert.equal(registry.size, 0)
})

function fakeReachabilityEnv() {
  const docEl = {}
  const doc = { documentElement: docEl, scrollingElement: null }
  const view = {
    innerWidth: 1536,
    innerHeight: 912,
    scrollX: 0,
    scrollY: 0,
    getComputedStyle(element) {
      return element._style
    },
  }
  function element(parentElement, style, box) {
    return {
      _style: style,
      parentElement,
      clientLeft: 0,
      clientTop: 0,
      scrollLeft: 0,
      scrollTop: 0,
      ...box,
      getBoundingClientRect() {
        return { left: box.left, top: box.top, right: box.left + box.width, bottom: box.top + box.height, width: box.width, height: box.height }
      },
    }
  }
  const range = (startEl, rects) => ({
    startContainer: { nodeType: 3, parentElement: startEl },
    getClientRects() {
      return rects.map((rect) => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height }))
    },
  })
  return { doc, view, element, range }
}

test('reachability drops ellipsis-clipped text and keeps rows reachable in real scroll containers', () => {
  const { doc, view, element, range } = fakeReachabilityEnv()
  const clipped = element(doc.documentElement, { overflowX: 'hidden', overflowY: 'hidden' }, {
    left: 430, top: 100, width: 642, height: 20, clientWidth: 642, clientHeight: 20, scrollWidth: 12000, scrollHeight: 20,
  })
  const clippedStart = { nodeType: 1, parentElement: clipped }
  const filter = internals.createRangeReachabilityFilter(doc, view)
  assert.equal(filter(range(clippedStart, [{ left: 10050, top: 102, width: 13, height: 17 }])), false)
  assert.equal(filter(range(clippedStart, [{ left: 500, top: 102, width: 13, height: 17 }])), true)

  const main = element(doc.documentElement, { overflowX: 'hidden', overflowY: 'auto' }, {
    left: 280, top: 91, width: 882, height: 822, clientWidth: 882, clientHeight: 822, scrollWidth: 882, scrollHeight: 41722,
  })
  main.scrollTop = 20000
  const mainStart = { nodeType: 1, parentElement: main }
  assert.equal(filter(range(mainStart, [{ left: 446, top: -10000, width: 14, height: 18 }])), true)

  main.scrollTop = 0
  main.scrollHeight = 922
  assert.equal(filter(range(mainStart, [{ left: 446, top: 5000, width: 14, height: 18 }])), false)
})

test('a horizontally scrollable block is reachable, but its hidden inactive pane is not', () => {
  const { doc, view, element, range } = fakeReachabilityEnv()
  const main = element(doc.documentElement, { overflowX: 'hidden', overflowY: 'hidden' }, {
    left: 280, top: 91, width: 882, height: 822, clientWidth: 882, clientHeight: 822, scrollWidth: 882, scrollHeight: 822,
  })
  const pre = element(main, { overflowX: 'auto', overflowY: 'hidden' }, {
    left: 300, top: 200, width: 713, height: 300, clientWidth: 713, clientHeight: 300, scrollWidth: 5000, scrollHeight: 300,
  })
  const preStart = { nodeType: 1, parentElement: pre }
  const filter = internals.createRangeReachabilityFilter(doc, view)
  assert.equal(filter(range(preStart, [{ left: 5000, top: 220, width: 13, height: 18 }])), true)

  const inactivePane = element(main, { overflowX: 'auto', overflowY: 'hidden' }, {
    left: 12000, top: 200, width: 713, height: 300, clientWidth: 713, clientHeight: 300, scrollWidth: 5000, scrollHeight: 300,
  })
  const inactiveStart = { nodeType: 1, parentElement: inactivePane }
  assert.equal(filter(range(inactiveStart, [{ left: 12200, top: 220, width: 13, height: 18 }])), false)
})

test('hit-testing recognizes a match covered by the sticky composer as occluded', () => {
  const view = { innerWidth: 1536, innerHeight: 912 }
  const rect = [{ left: 745, top: 822, width: 14, height: 18.5 }]
  const target = {
    contains(node) {
      return node === this
    },
  }
  const overlay = {
    contains() {
      return false
    },
  }
  const range = {
    getClientRects() {
      return rect
    },
  }
  assert.equal(internals.isRangeUnoccluded(range, target, { elementFromPoint: () => overlay }, view), false)
  assert.equal(internals.isRangeUnoccluded(range, target, { elementFromPoint: () => target }, view), true)
  assert.equal(internals.isRangeUnoccluded(range, target, { elementFromPoint: () => null }, view), false)
})
