import * as fs from 'fs'
import * as path from 'path'

/** Names of the modules imported by a Lean source file. */
function parseImports(source: string): string[] {
  const code = source.replace(/--[^\n]*|\/-[\s\S]*?-\//g, '')
  const pattern = /^\s*(?:(?:public|private|meta)\s+)*import\s+(?:all\s+)?(\S+)/gm
  return Array.from(code.matchAll(pattern), (m) => m[1])
}

/** Path of the source file for `moduleName`, or null if it is not part of the game. */
function resolveModule(gameRoot: string, moduleName: string): string | null {
  const parts = (moduleName.match(/«[^»]+»|[^.«»]+/g) ?? []).map((p) => p.replace(/[«»]/g, ''))
  const file  = path.join(gameRoot, ...parts) + '.lean'
  return fs.existsSync(file) ? file : null
}

/** All of the game's own source files that `entryFile` imports, directly or indirectly. */
export function findImportedFiles(gameRoot: string, entryFile: string): Set<string> {
  const seen  = new Set<string>([entryFile])
  const queue = [entryFile]
  while (queue.length > 0) {
    for (const moduleName of parseImports(fs.readFileSync(queue.pop()!, 'utf-8'))) {
      const file = resolveModule(gameRoot, moduleName)
      if (file && !seen.has(file)) {
        seen.add(file)
        queue.push(file)
      }
    }
  }
  return seen
}
