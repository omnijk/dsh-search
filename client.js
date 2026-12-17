window.__ModuleLoader__.load({
  id: '@local/dsh-search',
  factory(require) {
    'use strict'

    const ReactNS = require('react')
    const React = ReactNS && ReactNS.createElement !== undefined ? ReactNS : ReactNS.default
    const h = React.createElement
    const { useEffect, useRef, useState } = React

    /** Locale namespace owned by this plugin. */
    const NS = 'dshPageFind'
    /** Private marker on every node this plugin renders; those nodes are never searched. */
    const UI_ATTR = 'data-dsh-page-find'
    /** Custom Highlight registry names. */
    const HIGHLIGHT_ALL = 'dsh-page-find-match'
    const HIGHLIGHT_CURRENT = 'dsh-page-find-current'
    /**
     * Embedded code editors and terminals own Ctrl+F for their own find UI.
     * Outside these surfaces the find bar takes the shortcut before the
     * installed conversation-search plugin's bubble listener can claim it.
     */
    const BLOCKED_TARGET = '.cm-editor, .xterm, .xterm-helper-textarea'
    const SKIP_TAGS = new Set([
      'SCRIPT',
      'STYLE',
      'NOSCRIPT',
      'TEMPLATE',
      'TEXTAREA',
      'INPUT',
      'SELECT',
      'OPTION',
      'OPTGROUP',
      'SVG',
      'CANVAS',
      'IFRAME',
      'OBJECT',
      'EMBED',
      'AUDIO',
      'VIDEO',
    ])
    const WHITESPACE = /\s/
    const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '')

    const zh = {
      'placeholder': '在页面中查找',
      'region': '页面内查找',
      'input': '查找关键字',
      'previous': '上一个匹配',
      'previousTitle': '上一个匹配 (Shift+Enter)',
      'next': '下一个匹配',
      'nextTitle': '下一个匹配 (Enter)',
      'close': '关闭查找',
      'closeTitle': '关闭 (Esc)',
      'count.empty': '输入关键字以查找当前页面',
      'count.none': '未找到匹配',
      'count.status': '第 {current} 个匹配，共 {total} 个',
      'unsupported': '当前环境不支持页面内高亮',
    }

    const en = {
      'placeholder': 'Find in page',
      'region': 'Find in page',
      'input': 'Search this page',
      'previous': 'Previous match',
      'previousTitle': 'Previous match (Shift+Enter)',
      'next': 'Next match',
      'nextTitle': 'Next match (Enter)',
      'close': 'Close find',
      'closeTitle': 'Close (Esc)',
      'count.empty': 'Type to find text on this page',
      'count.none': 'No matches',
      'count.status': 'Match {current} of {total}',
      'unsupported': 'In-page highlights are not supported in this environment',
    }

    const CSS = [
      '.dsh-page-find {',
      '  position: fixed;',
      '  top: max(16px, var(--dsh-frame-overlay-top, 16px));',
      '  right: 24px;',
      '  z-index: 2147483000;',
      '  -webkit-app-region: no-drag;',
      '  box-sizing: border-box;',
      '  display: flex;',
      '  align-items: center;',
      '  gap: 4px;',
      '  width: min(440px, calc(100vw - 24px));',
      '  height: 44px;',
      '  margin: 0;',
      '  padding: 0 6px 0 12px;',
      '  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, .42));',
      '  border-radius: 12px;',
      '  background: var(--dsw-alias-bg-layer-1, #fff);',
      '  color: var(--dsw-alias-label-primary, #1f2328);',
      '  box-shadow: 0 10px 28px color-mix(in srgb, var(--dsw-alias-label-secondary, #666) 26%, transparent), 0 2px 6px color-mix(in srgb, var(--dsw-alias-label-secondary, #666) 16%, transparent);',
      '  font-family: inherit;',
      '  font-size: 14px;',
      '  font-weight: 400;',
      '  line-height: 20px;',
      '  letter-spacing: normal;',
      '  text-align: left;',
      '  pointer-events: auto;',
      '  animation: dsh-page-find-enter 140ms cubic-bezier(.2, .8, .2, 1);',
      '}',
      '.dsh-page-find:focus-within {',
      '  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary, #2563eb) 68%, var(--dsw-alias-border-l2, transparent));',
      '  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary, #2563eb) 20%, transparent), 0 10px 28px color-mix(in srgb, var(--dsw-alias-label-secondary, #666) 26%, transparent), 0 2px 6px color-mix(in srgb, var(--dsw-alias-label-secondary, #666) 16%, transparent);',
      '}',
      '.dsh-page-find-icon {',
      '  display: inline-flex;',
      '  flex: 0 0 16px;',
      '  align-items: center;',
      '  justify-content: center;',
      '  width: 16px;',
      '  height: 16px;',
      '  color: var(--dsw-alias-label-secondary, #6b7280);',
      '  pointer-events: none;',
      '}',
      '.dsh-page-find-icon svg,',
      '.dsh-page-find-button svg {',
      '  display: block;',
      '  width: 16px;',
      '  height: 16px;',
      '}',
      '.dsh-page-find .dsh-page-find-input {',
      '  appearance: none;',
      '  -webkit-appearance: none;',
      '  flex: 1 1 auto;',
      '  box-sizing: border-box;',
      '  width: auto;',
      '  min-width: 0;',
      '  height: 32px;',
      '  margin: 0;',
      '  padding: 0 4px;',
      '  border: 0;',
      '  border-radius: 0;',
      '  outline: 0;',
      '  background: transparent;',
      '  box-shadow: none;',
      '  color: inherit;',
      '  font: inherit;',
      '  letter-spacing: inherit;',
      '  text-align: inherit;',
      '  caret-color: var(--dsw-alias-brand-primary, #2563eb);',
      '}',
      '.dsh-page-find .dsh-page-find-input::placeholder {',
      '  color: var(--dsw-alias-label-secondary, #6b7280);',
      '  opacity: 1;',
      '}',
      '.dsh-page-find .dsh-page-find-input::selection {',
      '  background: color-mix(in srgb, var(--dsw-alias-brand-primary, #2563eb) 26%, transparent);',
      '}',
      '.dsh-page-find-divider {',
      '  flex: 0 0 1px;',
      '  align-self: center;',
      '  width: 1px;',
      '  height: 18px;',
      '  margin: 0 2px;',
      '  background: var(--dsw-alias-border-l1, rgba(128, 128, 128, .24));',
      '}',
      '.dsh-page-find-count {',
      '  flex: 0 0 auto;',
      '  box-sizing: border-box;',
      '  min-width: 48px;',
      '  padding: 0 4px;',
      '  color: var(--dsw-alias-label-secondary, #6b7280);',
      '  font-size: 12.5px;',
      '  font-variant-numeric: tabular-nums;',
      '  line-height: 20px;',
      '  text-align: center;',
      '  white-space: nowrap;',
      '  user-select: none;',
      '}',
      '.dsh-page-find-count.is-empty {',
      '  color: var(--dsw-alias-state-error-primary, #d93025);',
      '  font-weight: 600;',
      '}',
      '.dsh-page-find-actions {',
      '  display: flex;',
      '  flex: 0 0 auto;',
      '  align-items: center;',
      '  gap: 1px;',
      '}',
      '.dsh-page-find .dsh-page-find-button {',
      '  appearance: none;',
      '  -webkit-appearance: none;',
      '  box-sizing: border-box;',
      '  display: inline-flex;',
      '  align-items: center;',
      '  justify-content: center;',
      '  width: 28px;',
      '  height: 28px;',
      '  margin: 0;',
      '  padding: 0;',
      '  border: 0;',
      '  border-radius: 8px;',
      '  outline: 0;',
      '  background: transparent;',
      '  box-shadow: none;',
      '  color: var(--dsw-alias-label-secondary, #6b7280);',
      '  cursor: pointer;',
      '  line-height: 0;',
      '  transition: background-color 120ms ease, color 120ms ease;',
      '}',
      '.dsh-page-find .dsh-page-find-button:hover:not(:disabled) {',
      '  background: color-mix(in srgb, var(--dsw-alias-label-primary, #111) 8%, transparent);',
      '  color: var(--dsw-alias-label-primary, #111);',
      '}',
      '.dsh-page-find .dsh-page-find-button:active:not(:disabled) {',
      '  background: color-mix(in srgb, var(--dsw-alias-label-primary, #111) 14%, transparent);',
      '}',
      '.dsh-page-find .dsh-page-find-button:focus-visible {',
      '  outline: 2px solid var(--dsw-alias-brand-primary, #2563eb);',
      '  outline-offset: -2px;',
      '}',
      '.dsh-page-find .dsh-page-find-button:disabled {',
      '  cursor: default;',
      '  opacity: .34;',
      '}',
      '.dsh-page-find-sr {',
      '  position: absolute;',
      '  width: 1px;',
      '  height: 1px;',
      '  margin: -1px;',
      '  padding: 0;',
      '  overflow: hidden;',
      '  clip: rect(0 0 0 0);',
      '  clip-path: inset(50%);',
      '  white-space: nowrap;',
      '  border: 0;',
      '}',
      '.dsh-page-find-locator-layer {',
      '  position: fixed;',
      '  inset: 0;',
      '  z-index: 2147482000;',
      '  pointer-events: none;',
      '  user-select: none;',
      '}',
      '.dsh-page-find-locator {',
      '  position: absolute;',
      '  box-sizing: border-box;',
      '  margin: 0;',
      '  padding: 0;',
      '  border: 2px solid var(--dsw-alias-state-warn-primary, #f5a623);',
      '  border-radius: 4px;',
      '  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f5a623) 26%, transparent);',
      '  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f5a623) 24%, transparent);',
      '  pointer-events: none;',
      '  user-select: none;',
      '}',
      '::highlight(dsh-page-find-match) {',
      '  background-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f5a623) 38%, transparent);',
      '}',
      '::highlight(dsh-page-find-current) {',
      '  background-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f5a623) 58%, transparent);',
      '  text-decoration: underline;',
      '  text-decoration-thickness: 2px;',
      '}',
      '@keyframes dsh-page-find-enter {',
      '  from { opacity: 0; transform: translateY(-6px) scale(.985); }',
      '  to { opacity: 1; transform: translateY(0) scale(1); }',
      '}',
      '@media (max-width: 600px) {',
      '  .dsh-page-find { top: max(8px, var(--dsh-frame-overlay-top, 8px)); right: 12px; left: 12px; width: auto; }',
      '}',
      '@media (prefers-reduced-motion: reduce) {',
      '  .dsh-page-find { animation: none; }',
      '  .dsh-page-find .dsh-page-find-button { transition: none; }',
      '}',
    ].join('\n')

    // #region Search core

    /** Collapse display whitespace so a DOM selection becomes a single-line query. */
    function cleanSelectionText(value) {
      return String(value === null || value === undefined ? '' : value).replace(/\s+/g, ' ').trim()
    }

    /** Collapse display whitespace and fold case for a literal, case-insensitive search. */
    function normalizeQuery(value) {
      return cleanSelectionText(value).toLowerCase()
    }

    /**
     * Build a normalized text buffer plus a per-code-unit map back to DOM text nodes.
     * Inline elements stay contiguous; block boundaries become a single virtual space.
     */
    function createIndexBuilder() {
      const parts = []
      const units = []
      let hasText = false
      let lastWasSpace = false
      let pendingSpace = false

      function addBoundary() {
        pendingSpace = true
      }

      function appendText(node, raw) {
        if (typeof raw !== 'string' || raw.length === 0) return
        for (let i = 0; i < raw.length; i += 1) {
          const ch = raw[i]
          if (WHITESPACE.test(ch)) {
            pendingSpace = true
            continue
          }
          if (pendingSpace) {
            if (hasText && !lastWasSpace) {
              parts.push(' ')
              units.push(null)
              lastWasSpace = true
            }
            pendingSpace = false
          }
          const lowered = ch.toLowerCase()
          if (lowered.length === 0) continue
          parts.push(lowered)
          for (let j = 0; j < lowered.length; j += 1) units.push({ node, offset: i })
          hasText = true
          lastWasSpace = false
        }
      }

      function finish() {
        return { text: parts.join(''), units }
      }

      return { addBoundary, appendText, finish }
    }

    /** Find non-overlapping literal matches in the normalized index. */
    function findInIndex(index, query) {
      const needle = normalizeQuery(query)
      if (needle.length === 0 || !index || typeof index.text !== 'string' || !Array.isArray(index.units)) return []
      const found = []
      let from = 0
      for (;;) {
        const at = index.text.indexOf(needle, from)
        if (at < 0) break
        const startUnit = index.units[at]
        const endUnit = index.units[at + needle.length - 1]
        if (startUnit && endUnit) {
          found.push({ start: at, end: at + needle.length, startUnit, endUnit })
        }
        from = at + needle.length
      }
      return found
    }

    function hasHighlightSupport() {
      return (
        typeof CSS !== 'undefined' &&
        CSS !== null &&
        CSS.highlights !== undefined &&
        CSS.highlights !== null &&
        typeof Highlight === 'function'
      )
    }

    function clearCustomHighlights() {
      if (!hasHighlightSupport()) return
      try {
        CSS.highlights.delete(HIGHLIGHT_ALL)
        CSS.highlights.delete(HIGHLIGHT_CURRENT)
      } catch (error) {
        /* The registry may already be gone during page teardown. */
      }
    }

    function buildDocumentIndex(root) {
      const builder = createIndexBuilder()
      if (!root) return builder.finish()
      const doc = root.ownerDocument || document
      const view = doc.defaultView || window

      function isHidden(el, style, untilFound, insideUntilFound) {
        if (el.hidden && !untilFound) return true
        if (!style) return false
        if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return true
        if (!untilFound) {
          const position = style.position || ''
          if (position === 'absolute' || position === 'fixed') {
            const clip = String(style.clip || '').replace(/\s+/g, ' ')
            const clipPath = String(style.clipPath || '').replace(/\s+/g, '')
            if (
              clip === 'rect(0px, 0px, 0px, 0px)' ||
              clip === 'rect(1px, 1px, 1px, 1px)' ||
              clipPath === 'inset(50%)'
            ) return true
            const width = /^-?\d+(?:\.\d+)?px$/i.test(String(style.width || '').trim()) ? Number.parseFloat(style.width) : NaN
            const height = /^-?\d+(?:\.\d+)?px$/i.test(String(style.height || '').trim()) ? Number.parseFloat(style.height) : NaN
            const clipped = style.overflow === 'hidden' || style.overflowX === 'hidden' || style.overflowY === 'hidden'
            if (clipped && Number.isFinite(width) && Number.isFinite(height) && width <= 1 && height <= 1) return true
          }
        }
        if (!untilFound && !insideUntilFound && style.display !== 'contents') {
          if (style.contentVisibility === 'hidden') return true
          if (typeof el.checkVisibility === 'function') {
            try {
              if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return true
            } catch (error) {
              /* Older implementations ignore the options; the style checks above still apply. */
            }
          }
        }
        return false
      }

      function visit(node, insideUntilFound) {
        if (node.nodeType === 3) {
          builder.appendText(node, node.nodeValue || '')
          return
        }
        if (node.nodeType !== 1) return
        const el = node
        const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : ''
        if (SKIP_TAGS.has(tag) || el.hasAttribute(UI_ATTR)) return
        const hiddenValue = el.getAttribute('hidden')
        const untilFound = typeof hiddenValue === 'string' && hiddenValue.toLowerCase() === 'until-found'
        const style = view.getComputedStyle(el)
        if (isHidden(el, style, untilFound, insideUntilFound)) return
        if (tag === 'BR') {
          builder.addBoundary()
          return
        }
        const display = style && typeof style.display === 'string' ? style.display : ''
        const block = display !== '' && display !== 'contents' && display !== 'none' && !display.startsWith('inline')
        if (block) builder.addBoundary()
        const hiddenContext = insideUntilFound || untilFound
        for (let child = el.firstChild; child !== null; child = child.nextSibling) visit(child, hiddenContext)
        if (block) builder.addBoundary()
      }

      visit(root, false)
      return builder.finish()
    }

    function createDomRanges(matches, doc) {
      const ranges = []
      for (let i = 0; i < matches.length; i += 1) {
        const match = matches[i]
        try {
          const range = doc.createRange()
          range.setStart(match.startUnit.node, match.startUnit.offset)
          range.setEnd(match.endUnit.node, match.endUnit.offset + 1)
          ranges.push(range)
        } catch (error) {
          /* A node detached between collection and range creation; skip that match. */
        }
      }
      return ranges
    }

    function publishAllHighlights(ranges, current) {
      if (!hasHighlightSupport()) return
      try {
        const all = new Highlight()
        for (let i = 0; i < ranges.length; i += 1) all.add(ranges[i])
        CSS.highlights.set(HIGHLIGHT_ALL, all)
        if (current >= 0 && current < ranges.length) {
          const active = new Highlight()
          active.add(ranges[current])
          CSS.highlights.set(HIGHLIGHT_CURRENT, active)
        } else {
          CSS.highlights.delete(HIGHLIGHT_CURRENT)
        }
      } catch (error) {
        console.error('[dsh-search] Could not update page highlights', error)
      }
    }

    function publishCurrentHighlight(ranges, current) {
      if (!hasHighlightSupport()) return
      try {
        if (ranges.length === 0 || current < 0 || current >= ranges.length) {
          CSS.highlights.delete(HIGHLIGHT_CURRENT)
          return
        }
        const active = new Highlight()
        active.add(ranges[current])
        CSS.highlights.set(HIGHLIGHT_CURRENT, active)
      } catch (error) {
        console.error('[dsh-search] Could not update the current match highlight', error)
      }
    }

    /** Per-line viewport boxes of a range, used for the visible current-match locator. */
    function getRangeViewportRects(range) {
      const result = []
      if (!range) return result
      try {
        const rects = typeof range.getClientRects === 'function' ? range.getClientRects() : []
        for (let i = 0; i < rects.length; i += 1) {
          const rect = rects[i]
          if (rect && rect.width > 0 && rect.height > 0) {
            result.push({ left: rect.left, top: rect.top, width: rect.width, height: rect.height })
          }
        }
        if (result.length === 0 && typeof range.getBoundingClientRect === 'function') {
          const rect = range.getBoundingClientRect()
          if (rect && rect.width > 0 && rect.height > 0) {
            result.push({ left: rect.left, top: rect.top, width: rect.width, height: rect.height })
          }
        }
      } catch (error) {
        /* A hidden or detached range has no usable viewport boxes. */
      }
      return result
    }

    function getRangeRect(range) {
      try {
        const rect = range.getBoundingClientRect()
        if (rect && (rect.width > 0 || rect.height > 0)) return rect
        const rects = range.getClientRects()
        for (let i = 0; i < rects.length; i += 1) {
          if (rects[i].width > 0 || rects[i].height > 0) return rects[i]
        }
      } catch (error) {
        /* Ignore a range whose layout box is temporarily unavailable. */
      }
      return null
    }

    function scrollElementBy(el, dx, dy) {
      const left = el.scrollLeft + dx
      const top = el.scrollTop + dy
      try {
        el.scrollTo({ left, top, behavior: 'instant' })
      } catch (error) {
        el.scrollLeft = left
        el.scrollTop = top
      }
    }

    /** Newer navigation supersedes any reveal-and-scroll retry still waiting on a frame. */
    let scrollEpoch = 0

    function findSearchableHiddenAncestors(range, doc) {
      const start = range.startContainer
      let element = start.nodeType === 1 ? start : start.parentElement
      const hidden = []
      while (element && element !== doc.documentElement) {
        const value = typeof element.getAttribute === 'function' ? element.getAttribute('hidden') : null
        if (typeof value === 'string' && value.toLowerCase() === 'until-found') hidden.push(element)
        element = element.parentElement
      }
      return hidden
    }

    /**
     * Bring the current match into view. Matches inside DSH's folded
     * `hidden="until-found"` rows first fire the same `beforematch` reveal used
     * by browser find, then retry after React has made those rows visible.
     * Scroll containers and finally the viewport are adjusted without editing
     * any host DOM.
     */
    function scrollRangeIntoView(range, allowReveal = true, epoch = -1) {
      if (!range || typeof window === 'undefined') return
      const doc = window.document
      if (allowReveal) epoch = ++scrollEpoch
      else if (epoch !== scrollEpoch) return
      const start = range.startContainer
      const startEl = start.nodeType === 1 ? start : start.parentElement
      if (!startEl) return

      const hidden = findSearchableHiddenAncestors(range, doc)
      if (hidden.length > 0) {
        if (!allowReveal) return
        try {
          const scroller = startEl.closest('[data-conversation-scroll]')
          if (scroller) scroller.dispatchEvent(new Event('beforematch'))
        } catch (error) {
          /* Older pages have no DSH scrollport; the folded element still reveals below. */
        }
        for (let i = hidden.length - 1; i >= 0; i -= 1) {
          try {
            hidden[i].dispatchEvent(new Event('beforematch'))
          } catch (error) {
            /* A detached row cannot be revealed; its retry will find no layout box. */
          }
        }
        const retry = () => {
          if (epoch === scrollEpoch) scrollRangeIntoView(range, false, epoch)
        }
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => requestAnimationFrame(retry))
        }
        setTimeout(retry, 80)
        setTimeout(retry, 260)
        return
      }

      let rect = getRangeRect(range)
      if (!rect) return

      const scrollers = []
      let parent = startEl.parentElement
      while (parent && parent !== doc.documentElement) {
        const style = window.getComputedStyle(parent)
        const oy = (style && style.overflowY) || ''
        const ox = (style && style.overflowX) || ''
        const scrollY = /^(auto|scroll|overlay)$/.test(oy) && parent.scrollHeight > parent.clientHeight + 1
        const scrollX = /^(auto|scroll|overlay)$/.test(ox) && parent.scrollWidth > parent.clientWidth + 1
        if (scrollX || scrollY) scrollers.push({ el: parent, scrollX, scrollY })
        parent = parent.parentElement
      }

      for (let i = 0; i < scrollers.length; i += 1) {
        rect = getRangeRect(range)
        if (!rect) break
        const scroller = scrollers[i]
        const el = scroller.el
        const box = el.getBoundingClientRect()
        let dx = 0
        let dy = 0
        if (scroller.scrollY) {
          const top = box.top + el.clientTop
          const bottom = top + el.clientHeight
          if (rect.top < top + 8 || rect.bottom > bottom - 8) {
            dy = rect.top + rect.height / 2 - (top + el.clientHeight / 2)
          }
        }
        if (scroller.scrollX) {
          const left = box.left + el.clientLeft
          const right = left + el.clientWidth
          if (rect.left < left + 8 || rect.right > right - 8) {
            dx = rect.left + rect.width / 2 - (left + el.clientWidth / 2)
          }
        }
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) scrollElementBy(el, dx, dy)
      }

      rect = getRangeRect(range)
      if (!rect) return
      const vw = window.innerWidth
      const vh = window.innerHeight
      let dx = 0
      let dy = 0
      if (rect.top < 16 || rect.bottom > vh - 16) dy = rect.top + rect.height / 2 - vh / 2
      if (rect.left < 12 || rect.right > vw - 12) dx = rect.left + rect.width / 2 - vw / 2
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        try {
          window.scrollBy({ left: dx, top: dy, behavior: 'instant' })
        } catch (error) {
          try {
            window.scrollBy(dx, dy)
          } catch (ignored) {
            /* A transient layout can leave the viewport unscrollable for one frame. */
          }
        }
      }
    }

    // #endregion

    // #region DOM and shortcut helpers

    /** Text currently selected on the page, or in a non-password text field. */
    function readSelectedText() {
      if (typeof document === 'undefined') return ''
      const active = document.activeElement
      if (active && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT')) {
        const type = String(active.getAttribute('type') || 'text').toLowerCase()
        const textual = active.tagName === 'TEXTAREA' || type === 'text' || type === 'search' || type === 'url' || type === 'tel' || type === 'email'
        try {
          if (
            textual &&
            typeof active.selectionStart === 'number' &&
            typeof active.selectionEnd === 'number' &&
            active.selectionEnd > active.selectionStart
          ) {
            return cleanSelectionText(active.value.slice(active.selectionStart, active.selectionEnd))
          }
        } catch (error) {
          return ''
        }
        return ''
      }
      if (typeof window === 'undefined' || typeof window.getSelection !== 'function') return ''
      try {
        const selection = window.getSelection()
        if (!selection || selection.isCollapsed || selection.rangeCount === 0) return ''
        return cleanSelectionText(selection.toString())
      } catch (error) {
        return ''
      }
    }

    function isInsideFindUi(node) {
      if (!node) return false
      const el = node.nodeType === 1 ? node : node.parentElement
      if (!el || typeof el.closest !== 'function') return false
      try {
        return el.closest('[' + UI_ATTR + ']') !== null
      } catch (error) {
        return false
      }
    }

    function isBlockedTarget(target) {
      if (!target || typeof target.closest !== 'function') return false
      if (isInsideFindUi(target)) return false
      try {
        return target.closest(BLOCKED_TARGET) !== null
      } catch (error) {
        return false
      }
    }

    function isRelevantMutation(mutation) {
      if (isInsideFindUi(mutation.target)) return false
      if (mutation.type === 'childList') {
        const nodes = []
        for (let i = 0; i < mutation.addedNodes.length; i += 1) nodes.push(mutation.addedNodes[i])
        for (let i = 0; i < mutation.removedNodes.length; i += 1) nodes.push(mutation.removedNodes[i])
        if (nodes.length === 0) return false
        for (let i = 0; i < nodes.length; i += 1) {
          if (!isInsideFindUi(nodes[i])) return true
        }
        return false
      }
      return true
    }

    // #endregion

    // #region React UI

    function formatFallback(dict, key, vars) {
      let text = dict[key] || key
      if (vars) {
        for (const name of Object.keys(vars)) text = text.split('{' + name + '}').join(String(vars[name]))
      }
      return text
    }

    function IconSearch() {
      return h(
        'svg',
        {
          viewBox: '0 0 20 20',
          width: 16,
          height: 16,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
          focusable: false,
        },
        h('circle', { cx: 8.7, cy: 8.7, r: 5.3 }),
        h('path', { d: 'm12.7 12.7 4 4' }),
      )
    }

    function IconChevron(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 20 20',
          width: 16,
          height: 16,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
          focusable: false,
        },
        h('path', { d: props.up ? 'm5.5 12 4.5-4.5 4.5 4.5' : 'm5.5 8 4.5 4.5L14.5 8' }),
      )
    }

    function IconClose() {
      return h(
        'svg',
        {
          viewBox: '0 0 20 20',
          width: 16,
          height: 16,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          'aria-hidden': true,
          focusable: false,
        },
        h('path', { d: 'm5.5 5.5 9 9m0-9-9 9' }),
      )
    }

    function FindOverlay(props) {
      const suppliedTranslate = props && typeof props.t === 'function' ? props.t : null
      const t = suppliedTranslate || ((key, vars) => formatFallback(en, key, vars))

      const [open, setOpen] = useState(false)
      const [query, setQuery] = useState('')
      const [focusTick, setFocusTick] = useState(0)
      const [composeTick, setComposeTick] = useState(0)
      const [status, setStatus] = useState({ current: -1, total: 0 })
      const [locatorRects, setLocatorRects] = useState([])

      const openRef = useRef(false)
      const queryRef = useRef('')
      const searchedQueryRef = useRef('')
      const composingRef = useRef(false)
      const inputRef = useRef(null)
      const rangesRef = useRef([])
      const currentRef = useRef(-1)
      const previousFocusRef = useRef(null)
      const searchTimerRef = useRef(null)
      const mutationTimerRef = useRef(null)
      const apiRef = useRef(null)
      const locatorKeyRef = useRef('')

      function updateStatus(current, total) {
        setStatus((previous) => (previous.current === current && previous.total === total ? previous : { current, total }))
      }

      function clearLocator() {
        if (locatorKeyRef.current === '') return
        locatorKeyRef.current = ''
        setLocatorRects([])
      }

      /** Paint the visible locator box around the current match's exact line fragments. */
      function updateLocator(range) {
        const raw = range ? getRangeViewportRects(range) : []
        const next = []
        for (let i = 0; i < raw.length; i += 1) {
          const rect = raw[i]
          next.push({
            left: Math.round((rect.left - 2) * 10) / 10,
            top: Math.round((rect.top - 1.5) * 10) / 10,
            width: Math.round((rect.width + 4) * 10) / 10,
            height: Math.round((rect.height + 3) * 10) / 10,
          })
        }
        const key = next.map((rect) => rect.left + ',' + rect.top + ',' + rect.width + ',' + rect.height).join('|')
        if (key === locatorKeyRef.current) return
        locatorKeyRef.current = key
        setLocatorRects(next)
      }

      /** Follow layout after an instant scroll or a hidden-until-found reveal. */
      function followRange(range) {
        const epoch = scrollEpoch
        const tick = () => {
          if (openRef.current && epoch === scrollEpoch) updateLocator(range)
        }
        tick()
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => requestAnimationFrame(tick))
        }
        setTimeout(tick, 80)
        setTimeout(tick, 260)
      }

      function searchNow(preserveCurrent, shouldScroll) {
        const rawQuery = queryRef.current
        searchedQueryRef.current = normalizeQuery(rawQuery)
        if (searchedQueryRef.current.length === 0) {
          rangesRef.current = []
          currentRef.current = -1
          clearCustomHighlights()
          clearLocator()
          updateStatus(-1, 0)
          return
        }
        let index
        let matches
        try {
          index = buildDocumentIndex(document.body)
          matches = findInIndex(index, rawQuery)
        } catch (error) {
          console.error('[dsh-search] Search failed', error)
          rangesRef.current = []
          currentRef.current = -1
          clearCustomHighlights()
          clearLocator()
          updateStatus(-1, 0)
          return
        }
        const ranges = createDomRanges(matches, document)
        rangesRef.current = ranges
        let next = -1
        if (ranges.length > 0) {
          if (preserveCurrent && currentRef.current >= 0) {
            next = Math.min(currentRef.current, ranges.length - 1)
          } else {
            next = 0
          }
        }
        currentRef.current = next
        publishAllHighlights(ranges, next)
        updateStatus(next, ranges.length)
        if (next >= 0) {
          if (shouldScroll) scrollRangeIntoView(ranges[next])
          followRange(ranges[next])
        } else {
          clearLocator()
        }
      }

      function step(delta) {
        if (!openRef.current) return
        if (searchedQueryRef.current !== normalizeQuery(queryRef.current)) {
          // The query changed during the short debounce window. The first step
          // reveals the first (or, going backwards, last) fresh match instead
          // of skipping past a result the user has not seen yet.
          searchNow(false, true)
          const fresh = rangesRef.current
          if (delta < 0 && fresh.length > 1) {
            const last = fresh.length - 1
            currentRef.current = last
            publishCurrentHighlight(fresh, last)
            updateStatus(last, fresh.length)
            scrollRangeIntoView(fresh[last])
            followRange(fresh[last])
          }
          return
        }
        const ranges = rangesRef.current
        if (ranges.length === 0) return
        const previous = currentRef.current >= 0 ? currentRef.current : delta > 0 ? -1 : 0
        const next = (previous + delta + ranges.length) % ranges.length
        currentRef.current = next
        publishCurrentHighlight(ranges, next)
        updateStatus(next, ranges.length)
        scrollRangeIntoView(ranges[next])
        followRange(ranges[next])
      }

      function openFind() {
        const active = document.activeElement
        if (!openRef.current) {
          const selectedText = readSelectedText()
          if (selectedText) {
            queryRef.current = selectedText
            composingRef.current = false
            setQuery(selectedText)
          }
          previousFocusRef.current = active && !isInsideFindUi(active) ? active : null
          openRef.current = true
          // Resolve the initial count before the bar mounts, so the very first
          // painted frame already shows the real result instead of a 0/0 flash.
          searchNow(false, true)
          setOpen(true)
          return
        }
        // While the bar is already open, a fresh page selection replaces the
        // current query. With focus still in the find bar, Ctrl+F keeps the
        // familiar select-current-query behavior instead.
        if (!isInsideFindUi(active)) {
          const selectedText = readSelectedText()
          if (selectedText) {
            queryRef.current = selectedText
            composingRef.current = false
            setQuery(selectedText)
            searchNow(false, true)
          }
        }
        setFocusTick((value) => value + 1)
      }

      function closeFind() {
        if (!openRef.current) return
        openRef.current = false
        setOpen(false)
        scrollEpoch += 1
        clearTimeout(searchTimerRef.current)
        searchTimerRef.current = null
        clearTimeout(mutationTimerRef.current)
        mutationTimerRef.current = null
        rangesRef.current = []
        currentRef.current = -1
        searchedQueryRef.current = ''
        composingRef.current = false
        clearCustomHighlights()
        clearLocator()
        updateStatus(-1, 0)

        const active = document.activeElement
        const previous = previousFocusRef.current
        previousFocusRef.current = null
        if (isInsideFindUi(active) && previous && previous.isConnected && typeof previous.focus === 'function') {
          requestAnimationFrame(() => {
            try {
              previous.focus({ preventScroll: true })
            } catch (error) {
              /* The previously focused element may have become unfocusable. */
            }
          })
        }
      }

      apiRef.current = { searchNow, step, openFind, closeFind }

      // Closed -> open: focus and select the remembered query, then search what is rendered now.
      useEffect(() => {
        if (!open) return
        const input = inputRef.current
        if (input) {
          try {
            input.focus({ preventScroll: true })
          } catch (error) {
            input.focus()
          }
          input.select()
        }
        apiRef.current.searchNow(false, true)
      }, [open])

      // Refocus the input and select its existing query when Ctrl+F is pressed again.
      useEffect(() => {
        if (!open || focusTick === 0) return
        const input = inputRef.current
        if (!input) return
        try {
          input.focus({ preventScroll: true })
        } catch (error) {
          input.focus()
        }
        input.select()
      }, [focusTick])

      // Live search as the query changes (skipped mid-composition).
      useEffect(() => {
        if (!open || composingRef.current) return undefined
        clearTimeout(searchTimerRef.current)
        searchTimerRef.current = setTimeout(() => {
          searchTimerRef.current = null
          if (openRef.current) apiRef.current.searchNow(false, true)
        }, 50)
        return () => {
          clearTimeout(searchTimerRef.current)
          searchTimerRef.current = null
        }
      }, [query, composeTick, open])

      // Keep the locator box glued to the current match while inner scrollers or the page move.
      useEffect(() => {
        if (!open) return undefined
        let frame = 0
        const refresh = () => {
          if (frame || typeof requestAnimationFrame !== 'function') return
          frame = requestAnimationFrame(() => {
            frame = 0
            if (!openRef.current) return
            const range = rangesRef.current[currentRef.current]
            if (range) updateLocator(range)
          })
        }
        window.addEventListener('scroll', refresh, true)
        window.addEventListener('resize', refresh)
        return () => {
          if (frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame)
          window.removeEventListener('scroll', refresh, true)
          window.removeEventListener('resize', refresh)
        }
      }, [open])

      // One global shortcut listener: capture phase so the find bar owns Ctrl+F on normal pages.
      useEffect(() => {
        const onKeyDown = (event) => {
          if (event.defaultPrevented || event.isComposing) return
          const key = typeof event.key === 'string' ? event.key : ''
          const lower = key.toLowerCase()
          const code = typeof event.code === 'string' ? event.code : ''
          const primary = event.ctrlKey || (isMac && event.metaKey)

          if (primary && !event.altKey && !event.shiftKey && (lower === 'f' || code === 'KeyF')) {
            if (!openRef.current && isBlockedTarget(event.target)) return
            event.preventDefault()
            event.stopPropagation()
            if (!event.repeat) apiRef.current.openFind()
            return
          }

          if (!openRef.current) return
          let delta = 0
          if (key === 'F3' && !event.ctrlKey && !event.metaKey && !event.altKey) {
            delta = event.shiftKey ? -1 : 1
          } else if (primary && !event.altKey && (lower === 'g' || code === 'KeyG')) {
            delta = event.shiftKey ? -1 : 1
          } else {
            return
          }
          event.preventDefault()
          event.stopPropagation()
          apiRef.current.step(delta)
        }
        window.addEventListener('keydown', onKeyDown, true)
        return () => window.removeEventListener('keydown', onKeyDown, true)
      }, [])

      // Bubble-phase Escape for when the user clicked elsewhere on the page. Widgets
      // that already consumed Escape (dialogs, menus) have defaultPrevented or stopped it.
      useEffect(() => {
        const onEscape = (event) => {
          if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
          if (!openRef.current || isInsideFindUi(event.target)) return
          apiRef.current.closeFind()
        }
        window.addEventListener('keydown', onEscape, false)
        return () => window.removeEventListener('keydown', onEscape, false)
      }, [])

      // Rescan while the page changes underneath an open find bar (streaming replies, tab switches).
      useEffect(() => {
        if (!open) return undefined
        if (typeof MutationObserver !== 'function' || !document.body) return undefined
        const observer = new MutationObserver((mutations) => {
          let relevant = false
          for (let i = 0; i < mutations.length; i += 1) {
            if (isRelevantMutation(mutations[i])) {
              relevant = true
              break
            }
          }
          if (!relevant || mutationTimerRef.current !== null) return
          mutationTimerRef.current = setTimeout(() => {
            mutationTimerRef.current = null
            if (openRef.current) apiRef.current.searchNow(true, false)
          }, 120)
        })
        observer.observe(document.body, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true,
          attributeFilter: ['hidden', 'aria-hidden', 'open', 'class', 'style'],
        })
        return () => {
          observer.disconnect()
          if (mutationTimerRef.current !== null) {
            clearTimeout(mutationTimerRef.current)
            mutationTimerRef.current = null
          }
        }
      }, [open])

      // Unmount cleanup (plugin disabled or hot reloaded).
      useEffect(
        () => () => {
          openRef.current = false
          scrollEpoch += 1
          clearTimeout(searchTimerRef.current)
          clearTimeout(mutationTimerRef.current)
          rangesRef.current = []
          clearCustomHighlights()
        },
        [],
      )

      function handleQueryChange(event) {
        const value = event.target.value
        queryRef.current = value
        setQuery(value)
      }

      function handleCompositionStart() {
        composingRef.current = true
        clearTimeout(searchTimerRef.current)
        searchTimerRef.current = null
      }

      function handleCompositionEnd(event) {
        composingRef.current = false
        const value = event.currentTarget.value
        queryRef.current = value
        setQuery(value)
        setComposeTick((tick) => tick + 1)
      }

      function handleBarKeyDown(event) {
        event.stopPropagation()
        if (event.key === 'Escape') {
          if (event.nativeEvent && event.nativeEvent.isComposing) return
          event.preventDefault()
          apiRef.current.closeFind()
          return
        }
        if (event.target !== inputRef.current) return
        if (event.nativeEvent && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) return
        if (event.key === 'Enter') {
          event.preventDefault()
          apiRef.current.step(event.shiftKey ? -1 : 1)
        } else if (event.key === 'ArrowDown') {
          event.preventDefault()
          apiRef.current.step(1)
        } else if (event.key === 'ArrowUp') {
          event.preventDefault()
          apiRef.current.step(-1)
        }
      }

      function keepInputFocus(event) {
        event.preventDefault()
      }

      const normalizedQuery = normalizeQuery(query)
      const hasQuery = normalizedQuery.length > 0
      const total = status.total
      const current = status.current
      const countText = total > 0 && current >= 0 ? current + 1 + '/' + total : '0/0'
      const statusLabel = !hasQuery
        ? t('count.empty')
        : total === 0
          ? t('count.none')
          : t('count.status', { current: current + 1, total })
      const supportsHighlight = hasHighlightSupport()

      return h(
        React.Fragment,
        null,
        h('style', { key: 'style', [UI_ATTR]: 'style' }, CSS),
        open && locatorRects.length > 0
          ? h(
              'div',
              {
                key: 'locator',
                className: 'dsh-page-find-locator-layer',
                [UI_ATTR]: 'locator',
                'aria-hidden': true,
              },
              locatorRects.map((rect, index) =>
                h('div', {
                  key: index,
                  className: 'dsh-page-find-locator',
                  style: {
                    left: rect.left + 'px',
                    top: rect.top + 'px',
                    width: rect.width + 'px',
                    height: rect.height + 'px',
                  },
                }),
              ),
            )
          : null,
        open
          ? h(
              'section',
              {
                key: 'bar',
                className: 'dsh-page-find',
                [UI_ATTR]: 'bar',
                role: 'search',
                'aria-label': t('region'),
                onKeyDown: handleBarKeyDown,
              },
              h('span', { className: 'dsh-page-find-icon', 'aria-hidden': true }, h(IconSearch, null)),
              h('input', {
                ref: inputRef,
                className: 'dsh-page-find-input',
                type: 'text',
                value: query,
                placeholder: t('placeholder'),
                'aria-label': t('input'),
                title: supportsHighlight ? undefined : t('unsupported'),
                autoComplete: 'off',
                autoCorrect: 'off',
                autoCapitalize: 'off',
                spellCheck: false,
                enterKeyHint: 'search',
                onChange: handleQueryChange,
                onCompositionStart: handleCompositionStart,
                onCompositionEnd: handleCompositionEnd,
              }),
              h('span', { className: 'dsh-page-find-divider', 'aria-hidden': true }),
              h(
                'span',
                {
                  className: 'dsh-page-find-count' + (hasQuery && total === 0 ? ' is-empty' : ''),
                  role: 'status',
                  'aria-live': 'polite',
                  'aria-atomic': 'true',
                },
                h('span', { 'aria-hidden': true }, countText),
                h('span', { className: 'dsh-page-find-sr' }, statusLabel),
              ),
              h(
                'div',
                { className: 'dsh-page-find-actions' },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-page-find-button',
                    'aria-label': t('previous'),
                    title: t('previousTitle'),
                    disabled: total === 0,
                    onMouseDown: keepInputFocus,
                    onClick: () => apiRef.current.step(-1),
                  },
                  h(IconChevron, { up: true }),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-page-find-button',
                    'aria-label': t('next'),
                    title: t('nextTitle'),
                    disabled: total === 0,
                    onMouseDown: keepInputFocus,
                    onClick: () => apiRef.current.step(1),
                  },
                  h(IconChevron, { up: false }),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-page-find-button',
                    'aria-label': t('close'),
                    title: t('closeTitle'),
                    onMouseDown: keepInputFocus,
                    onClick: () => apiRef.current.closeFind(),
                  },
                  h(IconClose, null),
                ),
              ),
            )
          : null,
      )
    }

    // #endregion

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-search: dictionaries')
      ctx.effect(
        () =>
          ctx.slots.inject('shell.overlay', () =>
            ctx.slots.register(
              {
                name: 'shell.overlay',
                id: 'dsh-page-find',
                order: 1000,
                locale: NS,
              },
              FindOverlay,
            ),
          ),
        'dsh-search: find bar overlay',
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply,
      _internals: {
        cleanSelectionText,
        normalizeQuery,
        createIndexBuilder,
        findInIndex,
        hasHighlightSupport,
        buildDocumentIndex,
        findSearchableHiddenAncestors,
        getRangeViewportRects,
        isRelevantMutation,
        highlightNames: { all: HIGHLIGHT_ALL, current: HIGHLIGHT_CURRENT },
        blockedTarget: BLOCKED_TARGET,
      },
    }
  },
})
