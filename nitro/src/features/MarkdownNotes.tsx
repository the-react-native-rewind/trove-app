// Ported from ../src/components/MarkdownNotes.tsx.
//
// The Expo app drew notes with a native markdown renderer. NitroUI text is one
// string in one style, so this is a small block-level renderer instead:
// headings, paragraphs, bullet and numbered lists, task-list checkboxes, block
// quotes, fenced code and horizontal rules.
//
// Changed:
// - Inline marks (`**bold**`, `_italic_`, `` `code` ``, `~~struck~~`, links)
//   show as their plain text with the markers removed.
// - A link is tappable only when it is a whole line (or a whole list item).
//   A link in the middle of a sentence shows its text and cannot be opened.
// - Code blocks use the body typeface: no monospace font is bundled, and
//   there is no syntax colouring.
// - Tables and images are not drawn. A table shows as its source lines and
//   an image as its alt text.

import { View } from 'nitro-ui-renderer'
import type { ReactNode } from 'react'

import { httpLinkUrl } from '@/lib/markdown'
import { openURL } from '@/platform/linking'
import { radii, spacing, type Palette } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import type { FontName } from '@/ui/fonts'
import { Icon } from '@/ui/Icon'
import { Text } from '@/ui/Text'

type Marker =
  | { kind: 'bullet' }
  | { kind: 'number'; value: number }
  | { kind: 'task'; checked: boolean }

type Block =
  | { type: 'heading'; level: number; text: string }
  | { type: 'paragraph'; lines: string[] }
  | { type: 'item'; depth: number; marker: Marker; lines: string[] }
  | { type: 'quote'; blocks: Block[] }
  | { type: 'code'; text: string }
  | { type: 'rule' }

const FENCE = /^\s{0,3}(```+|~~~+)/
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/
const RULE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/
const QUOTE = /^\s{0,3}>\s?(.*)$/
const BULLET = /^(\s*)[-*+]\s+(.*)$/
const NUMBERED = /^(\s*)(\d{1,9})[.)]\s+(.*)$/
const TASK = /^\[([ xX])\]\s+(.*)$/

function indentDepth(indent: string): number {
  const width = indent.replace(/\t/g, '    ').length
  return Math.min(4, Math.floor(width / 2))
}

function parse(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const blocks: Block[] = []
  let paragraph: string[] = []
  let item: Extract<Block, { type: 'item' }> | null = null

  function flush() {
    if (paragraph.length > 0) blocks.push({ type: 'paragraph', lines: paragraph })
    paragraph = []
    item = null
  }

  let index = 0
  while (index < lines.length) {
    const line = lines[index] ?? ''

    const fence = FENCE.exec(line)
    if (fence) {
      flush()
      const marker = (fence[1] ?? '```').slice(0, 3)
      const body: string[] = []
      index += 1
      while (index < lines.length && !(lines[index] ?? '').trimStart().startsWith(marker)) {
        body.push(lines[index] ?? '')
        index += 1
      }
      // Step over the closing fence. A fence left open runs to the end.
      index += 1
      blocks.push({ type: 'code', text: body.join('\n') })
      continue
    }

    if (line.trim() === '') {
      flush()
      index += 1
      continue
    }

    const heading = HEADING.exec(line)
    if (heading) {
      flush()
      blocks.push({ type: 'heading', level: (heading[1] ?? '#').length, text: heading[2] ?? '' })
      index += 1
      continue
    }

    if (RULE.test(line)) {
      flush()
      blocks.push({ type: 'rule' })
      index += 1
      continue
    }

    if (QUOTE.test(line)) {
      flush()
      const quoted: string[] = []
      while (index < lines.length) {
        const match = QUOTE.exec(lines[index] ?? '')
        if (!match) break
        quoted.push(match[1] ?? '')
        index += 1
      }
      blocks.push({ type: 'quote', blocks: parse(quoted.join('\n')) })
      continue
    }

    const bullet = BULLET.exec(line)
    const numbered = bullet ? null : NUMBERED.exec(line)
    if (bullet || numbered) {
      flush()
      const depth = indentDepth((bullet ?? numbered)?.[1] ?? '')
      let text: string
      let marker: Marker
      if (bullet) {
        const task = TASK.exec(bullet[2] ?? '')
        text = task ? (task[2] ?? '') : (bullet[2] ?? '')
        marker = task ? { kind: 'task', checked: task[1] !== ' ' } : { kind: 'bullet' }
      } else {
        text = numbered?.[3] ?? ''
        marker = { kind: 'number', value: Number(numbered?.[2] ?? '1') }
      }
      item = { type: 'item', depth, marker, lines: [text] }
      blocks.push(item)
      index += 1
      continue
    }

    // Anything else carries on the list item or paragraph above it. Single
    // newlines stay line breaks, so notes imported from Notion do not collapse
    // into one paragraph.
    if (item !== null) item.lines.push(line.trim())
    else paragraph.push(line.trim())
    index += 1
  }
  flush()
  return blocks
}

// Backslash-escaped punctuation is parked in the private-use range while the
// markers come off, so `\*` is still a star afterwards.
const ESCAPED = /\\([\\`*_{}[\]()#+\-.!>~|])/g
const PARKED = /[\uE000-\uE07F]/g
const PARK_BASE = 0xe000

/** A line's words with the inline markers taken off. */
function inlineText(line: string): string {
  let text = line.replace(ESCAPED, (_match, char: string) => String.fromCharCode(PARK_BASE + char.charCodeAt(0)))
  text = text.replace(/!\[([^\]]*)]\([^)]*\)/g, '$1')
  text = text.replace(/\[([^\]]+)]\([^)]*\)/g, '$1')
  text = text.replace(/<((?:https?:\/\/|mailto:)[^>\s]+)>/g, '$1')
  text = text.replace(/`([^`]+)`/g, '$1')
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1')
  text = text.replace(/__([^_]+)__/g, '$1')
  text = text.replace(/\*([^*\n]+)\*/g, '$1')
  text = text.replace(/(^|\s)_([^_\n]+)_(?=[\s.,;:!?]|$)/g, '$1$2')
  text = text.replace(/~~([^~]+)~~/g, '$1')
  return text.replace(PARKED, (char) => String.fromCharCode(char.charCodeAt(0) - PARK_BASE))
}

/** The link a line consists of, when it is nothing else. http(s) only. */
function wholeLineLink(line: string): { label: string; url: string } | null {
  const trimmed = line.trim()
  const named = /^\[([^\]]+)]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)$/.exec(trimmed)
  const bare = named ? null : /^<?(https?:\/\/[^\s>]+)>?$/.exec(trimmed)
  const target = named?.[2] ?? bare?.[1]
  if (target === undefined) return null
  const url = httpLinkUrl(target)
  if (url === null) return null
  return { label: named ? inlineText(named[1] ?? '') : target, url }
}

/** `color` names a palette colour, so a look reads the same in light and dark. */
type TextLook = { font: FontName; size: number; lineHeight: number; color: keyof Palette }

const BODY: TextLook = { font: 'HankenGrotesk_400Regular', size: 15.5, lineHeight: 22, color: 'ink' }

const HEADINGS: Record<number, TextLook> = {
  1: { font: 'Fraunces_600SemiBold', size: 22, lineHeight: 28, color: 'ink' },
  2: { font: 'Fraunces_600SemiBold', size: 19, lineHeight: 24, color: 'ink' },
  3: { font: 'Fraunces_600SemiBold', size: 17, lineHeight: 22, color: 'ink' },
  4: { font: 'HankenGrotesk_600SemiBold', size: 15.5, lineHeight: 22, color: 'ink' },
  5: { font: 'HankenGrotesk_600SemiBold', size: 15.5, lineHeight: 22, color: 'ink' },
  6: { font: 'HankenGrotesk_600SemiBold', size: 13, lineHeight: 18, color: 'inkSoft' },
}

const BLOCK_GAP = 10
const ITEM_GAP = 4
const CHECKBOX = 18

function open(url: string) {
  // A link the system cannot open is left alone.
  void openURL(url).catch(() => {})
}

/**
 * Lines of running text. A line that is only a link becomes its own tappable
 * text; the lines between links are drawn together so they wrap as one.
 */
function Lines({ lines, look }: { lines: string[]; look: TextLook }) {
  const colors = useColors()
  const pieces: ReactNode[] = []
  let run: string[] = []

  function flushRun() {
    if (run.length === 0) return
    pieces.push(
      <Text key={pieces.length} font={look.font} size={look.size} lineHeight={look.lineHeight} color={colors[look.color]}>
        {run.join('\n')}
      </Text>,
    )
    run = []
  }

  for (const line of lines) {
    const link = wholeLineLink(line)
    if (link === null) {
      run.push(inlineText(line))
      continue
    }
    flushRun()
    pieces.push(
      <Text
        key={pieces.length}
        font="HankenGrotesk_500Medium"
        size={look.size}
        lineHeight={look.lineHeight}
        color={colors.brandDeep}
        onPress={() => open(link.url)}
      >
        {link.label}
      </Text>,
    )
  }
  flushRun()

  if (pieces.length === 1) return pieces[0]
  return <View>{pieces}</View>
}

function ItemMarker({ marker }: { marker: Marker }) {
  const colors = useColors()
  if (marker.kind === 'bullet') {
    return (
      <View layout={{ width: 18, height: BODY.lineHeight, alignItems: 'center', justifyContent: 'center' }}>
        <View layout={{ width: 5, height: 5 }} style={{ background: colors.brand, cornerRadius: 2.5 }} />
      </View>
    )
  }
  if (marker.kind === 'number') {
    return (
      <Text
        font="HankenGrotesk_500Medium"
        size={BODY.size}
        lineHeight={BODY.lineHeight}
        color={colors.brandDeep}
        align="end"
        layout={{ minWidth: 18 }}
      >
        {marker.value}.
      </Text>
    )
  }
  return (
    <View layout={{ height: BODY.lineHeight, justifyContent: 'center' }}>
      <View
        layout={{
          width: CHECKBOX,
          height: CHECKBOX,
          borderWidth: marker.checked ? 0 : 1.5,
          alignItems: 'center',
          justifyContent: 'center',
        }}
        style={{
          cornerRadius: 4,
          background: marker.checked ? colors.brand : undefined,
          borderColor: colors.inkFaint,
        }}
      >
        {marker.checked ? <Icon name="checkmark" size={13} color={colors.onBrand} /> : null}
      </View>
    </View>
  )
}

/**
 * Numbered items count up from the first number written, the way markdown
 * renders them, whatever the later numbers say.
 */
function numberItems(blocks: Block[]): Block[] {
  const counters = new Map<number, number>()
  return blocks.map((block) => {
    if (block.type !== 'item') {
      counters.clear()
      return block
    }
    for (const depth of [...counters.keys()]) if (depth > block.depth) counters.delete(depth)
    if (block.marker.kind !== 'number') {
      counters.delete(block.depth)
      return block
    }
    const value = counters.has(block.depth) ? (counters.get(block.depth) ?? 0) + 1 : block.marker.value
    counters.set(block.depth, value)
    return { ...block, marker: { kind: 'number', value } }
  })
}

function Blocks({ blocks, look }: { blocks: Block[]; look: TextLook }) {
  const numbered = numberItems(blocks)
  return (
    <View>
      {numbered.map((block, index) => {
        const previous = numbered[index - 1]
        // List items sit closer to each other than blocks do.
        const marginTop =
          index === 0 ? 0 : block.type === 'item' && previous?.type === 'item' ? ITEM_GAP : BLOCK_GAP
        return (
          <View key={index} layout={{ marginTop }}>
            <BlockView block={block} look={look} />
          </View>
        )
      })}
    </View>
  )
}

function BlockView({ block, look }: { block: Block; look: TextLook }) {
  const colors = useColors()
  switch (block.type) {
    case 'heading':
      return <Lines lines={[block.text]} look={HEADINGS[block.level] ?? BODY} />
    case 'paragraph':
      return <Lines lines={block.lines} look={look} />
    case 'item': {
      const checked = block.marker.kind === 'task' && block.marker.checked
      return (
        <View
          layout={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: spacing.sm,
            marginLeft: block.depth * spacing.lg,
          }}
        >
          <ItemMarker marker={block.marker} />
          <View layout={{ flex: 1 }}>
            <Lines lines={block.lines} look={checked ? { ...look, color: 'inkSoft' } : look} />
          </View>
        </View>
      )
    }
    case 'quote':
      return (
        <View layout={{ flexDirection: 'row', overflow: 'hidden' }} style={{ background: colors.surfaceAlt }}>
          <View layout={{ width: 3 }} style={{ background: colors.brand }} />
          <View layout={{ flex: 1, padding: spacing.md }}>
            <Blocks blocks={block.blocks} look={{ ...BODY, color: 'inkSoft' }} />
          </View>
        </View>
      )
    case 'code':
      return (
        <View
          layout={{ padding: spacing.md, borderWidth: 1 }}
          style={{ background: colors.codeSurface, borderColor: colors.codeBorder, cornerRadius: radii.sm }}
        >
          <Text size={13} lineHeight={20} color={colors.codeInk}>
            {block.text}
          </Text>
        </View>
      )
    case 'rule':
      return <View layout={{ height: 1, marginVertical: spacing.xs }} style={{ background: colors.hairline }} />
  }
}

/**
 * Read-only notes. Editing stays plain text. Single newlines stay line breaks
 * so notes imported from Notion do not collapse into one paragraph. Task-list
 * items draw a checkbox, which cannot be toggled here, and fenced code keeps
 * its own block.
 */
export function MarkdownNotes({ markdown }: { markdown: string }) {
  return <Blocks blocks={parse(markdown)} look={BODY} />
}
