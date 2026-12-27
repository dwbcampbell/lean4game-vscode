/** Commands that change how later declarations in the same file are elaborated. */
const SCOPE_COMMAND =
  /^(?:(?:noncomputable\s+)?section|namespace|end|open|variable|universe|set_option|include|omit)\b/

const OPENS_SCOPE = /^(?:(?:noncomputable\s+)?section|namespace|mutual)\b/

/**
 * Blank out comments and string literals, keeping line breaks and offsets, so
 * that prose such as an `Introduction` is never mistaken for Lean commands.
 */
function maskCommentsAndStrings(source: string): string {
  const blank = (s: string) => s.replace(/[^\n]/g, ' ')
  let out = ''
  let i = 0
  while (i < source.length) {
    let end = i
    if (source.startsWith('--', i)) {
      const newline = source.indexOf('\n', i)
      end = newline === -1 ? source.length : newline
    } else if (source.startsWith('/-', i)) {
      // Block comments (and docstrings) nest in Lean.
      let depth = 1
      end = i + 2
      while (end < source.length && depth > 0) {
        if (source.startsWith('/-', end)) { depth++; end += 2 }
        else if (source.startsWith('-/', end)) { depth--; end += 2 }
        else end++
      }
    } else if (source[i] === '"') {
      end = i + 1
      while (end < source.length && source[end] !== '"') {
        end += source[end] === '\\' ? 2 : 1
      }
      end = Math.min(end + 1, source.length)
    } else if (source.startsWith(`'"'`, i) || source.startsWith(`'\\"'`, i)) {
      // Character literals containing a quote do not start a string.
      end = source.indexOf(`'`, i + 2) + 1
    }

    if (end > i) {
      out += blank(source.slice(i, end))
      i = end
    } else {
      out += source[i++]
    }
  }
  return out
}

/**
 * Collect the commands (`namespace`, `open`, `variable`, …) still in effect at
 * the end of `source`, in source order.
 *
 * Importing a module does not bring these along, so a file that restates a
 * theorem from that module has to repeat them. Scopes already closed by `end`
 * are dropped, and `… in` commands are kept only if they apply to whatever
 * directly follows `source`.
 */
export function extractScopeCommands(source: string): string[] {
  const lines  = source.split('\n')
  const masked = maskCommentsAndStrings(source).split('\n')

  // One frame per open scope; the first frame is the file itself.
  const frames: string[][] = [[]]
  let pendingIn: string[] = []

  let i = 0
  while (i < lines.length) {
    // Commands start at column 0; indented lines continue the previous one.
    if (!/^\S/.test(masked[i])) { i++; continue }

    const start = i
    let last = i
    for (i++; i < lines.length && !/^\S/.test(masked[i]); i++) {
      if (masked[i].trim() !== '') last = i
    }

    const code = masked.slice(start, last + 1).join('\n').trimEnd()
    const text = lines.slice(start, last + 1).join('\n').trimEnd()
    const isScopeCommand = SCOPE_COMMAND.test(code)

    if (isScopeCommand && /\sin$/.test(code)) {
      pendingIn.push(text)
      continue
    }
    pendingIn = []

    if (/^end\b/.test(code)) {
      if (frames.length > 1) frames.pop()
    } else if (OPENS_SCOPE.test(code)) {
      frames.push([text])
    } else if (isScopeCommand) {
      frames[frames.length - 1].push(text)
    }
  }

  return [...frames.flat(), ...pendingIn]
}
