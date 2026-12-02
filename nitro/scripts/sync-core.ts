// Mirrors Trove's portable logic from ../src into src/core so the NitroUI
// bundler resolves it (and its dependencies) inside this project.
//
// ../src stays the single source of truth. Everything this script writes is
// generated, git-ignored, and must never be edited by hand:
//
//   src/core/            lib, data, theme, types and providers from ../src
//   src/supabase/        the few edge-function files that ../src/lib re-exports
//
// Files are copied verbatim. Their `@/...` imports resolve through tsconfig
// paths, and their Expo / React Native imports resolve to src/shims.
//
// A file in overrides/ replaces the file at the same path under ../src. Use
// one only when a file cannot run on NitroUI through shims alone.
//
//   bun scripts/sync-core.ts           one-off sync
//   bun scripts/sync-core.ts --watch   sync, then keep mirroring changes

import { watch } from 'node:fs'
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'

const repoRoot = resolve(import.meta.dir, '../..')
const sourceRoot = join(repoRoot, 'src')
const overridesRoot = resolve(import.meta.dir, '../overrides')
const appSource = resolve(import.meta.dir, '../src')
const coreRoot = join(appSource, 'core')

/** Directories under ../src that hold logic rather than views. */
const directories = ['lib', 'data', 'theme', 'types', 'providers']

/** Files that only make sense in the Expo app. */
const excluded = new Set([
  'lib/billing.native.ts', // RevenueCat; NitroUI uses the lib/billing.ts stub
  'lib/devtools.ts',
  'lib/devtools.web.ts',
  'lib/momentumSound.ts', // imports a .wav through Metro; ported with the Sound module
])

function isPortable(path: string): boolean {
  if (excluded.has(path)) return false
  if (!/\.(ts|tsx|json)$/.test(path)) return false
  if (/\.test\.tsx?$/.test(path)) return false
  if (/\.web\.tsx?$/.test(path)) return false
  return true
}

async function exists(path: string): Promise<boolean> {
  return stat(path).then(() => true, () => false)
}

async function listFiles(directory: string): Promise<string[]> {
  if (!(await exists(directory))) return []
  const entries = await readdir(directory, { withFileTypes: true, recursive: true })
  return entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name))
}

async function readIfExists(path: string): Promise<string | undefined> {
  return readFile(path, 'utf8').catch(() => undefined)
}

/** Relative imports in `content` that point outside ../src, as repo-relative paths. */
async function outsideImports(file: string, content: string): Promise<string[]> {
  const found: string[] = []
  for (const match of content.matchAll(/from\s+['"](\.{1,2}\/[^'"]+)['"]/g)) {
    const specifier = match[1]
    if (specifier === undefined) continue
    const target = resolve(dirname(file), specifier)
    if (target.startsWith(sourceRoot + '/')) continue
    for (const candidate of [target, `${target}.ts`, `${target}.tsx`]) {
      if (/\.tsx?$/.test(candidate) && (await exists(candidate))) {
        found.push(relative(repoRoot, candidate))
        break
      }
    }
  }
  return found
}

type Result = { written: number; removed: number; total: number }

async function sync(): Promise<Result> {
  // destination path -> content
  const wanted = new Map<string, string>()

  // 1. Logic under ../src.
  const outside = new Set<string>()
  for (const directory of directories) {
    for (const file of await listFiles(join(sourceRoot, directory))) {
      const path = relative(sourceRoot, file)
      if (!isPortable(path)) continue
      const content = await readFile(file, 'utf8')
      wanted.set(join(coreRoot, path), content)
      for (const dependency of await outsideImports(file, content)) outside.add(dependency)
    }
  }

  // 2. Files outside ../src that the logic re-exports, followed transitively.
  //    src/core/lib/x.ts imports '../../supabase/...', which from the mirror
  //    resolves to src/supabase/..., so that is where they go.
  const queue = [...outside]
  const seen = new Set<string>()
  while (queue.length > 0) {
    const path = queue.pop()
    if (path === undefined || seen.has(path)) continue
    seen.add(path)
    const file = join(repoRoot, path)
    const content = await readFile(file, 'utf8')
    wanted.set(join(appSource, path), content)
    for (const dependency of await outsideImports(file, content)) queue.push(dependency)
  }

  // 3. Overrides win over anything mirrored from ../src.
  for (const file of await listFiles(overridesRoot)) {
    wanted.set(join(coreRoot, relative(overridesRoot, file)), await readFile(file, 'utf8'))
  }

  let written = 0
  for (const [destination, content] of wanted) {
    // Skip unchanged files so the dev server only reloads on real edits.
    if ((await readIfExists(destination)) === content) continue
    await mkdir(dirname(destination), { recursive: true })
    await writeFile(destination, content)
    written += 1
  }

  let removed = 0
  for (const generatedRoot of [coreRoot, join(appSource, 'supabase')]) {
    for (const file of await listFiles(generatedRoot)) {
      if (wanted.has(file)) continue
      await rm(file)
      removed += 1
    }
  }

  return { written, removed, total: wanted.size }
}

const result = await sync()
console.log(`core: ${result.total} files mirrored (${result.written} written, ${result.removed} removed)`)

if (process.argv.includes('--watch')) {
  let pending: ReturnType<typeof setTimeout> | undefined
  const schedule = () => {
    clearTimeout(pending)
    pending = setTimeout(async () => {
      const next = await sync()
      if (next.written + next.removed > 0) {
        console.log(`core: ${next.written} written, ${next.removed} removed`)
      }
    }, 50)
  }
  for (const directory of directories) {
    watch(join(sourceRoot, directory), { recursive: true }, schedule)
  }
  if (await exists(overridesRoot)) watch(overridesRoot, { recursive: true }, schedule)
  console.log('core: watching ../src')
}
