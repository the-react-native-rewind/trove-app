import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const DIST = 'dist';
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_FILES = 20_000;

function walk(dir, files = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(path, files);
    } else if (entry.isFile()) {
      files.push(path);
    }
  }
  return files;
}

let files;
try {
  files = walk(DIST);
} catch (error) {
  console.error(`Workers asset check failed: ${DIST}/ is missing. Run the web export first.`);
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

if (!files.some((file) => relative(DIST, file) === 'index.html')) {
  console.error('Workers asset check failed: dist/index.html is missing.');
  process.exit(1);
}

if (files.length > MAX_FILES) {
  console.error(
    `Workers asset check failed: ${files.length} files exceeds the ${MAX_FILES} file limit for Workers static assets.`,
  );
  process.exit(1);
}

const oversized = files
  .map((file) => ({ file, size: statSync(file).size }))
  .filter(({ size }) => size > MAX_FILE_BYTES);

if (oversized.length > 0) {
  console.error('Workers asset check failed: files over the 25 MiB static asset limit:');
  for (const { file, size } of oversized) {
    console.error(`  ${relative(DIST, file)} (${(size / (1024 * 1024)).toFixed(2)} MiB)`);
  }
  process.exit(1);
}

console.log(
  `Workers asset check passed: ${files.length} files, largest ${(
    Math.max(...files.map((file) => statSync(file).size)) /
    (1024 * 1024)
  ).toFixed(2)} MiB.`,
);
