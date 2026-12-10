// Moves the Unreleased entries of changelog.md to the version being released.
// `pnpm version` runs it through the preversion and version scripts, so the
// changelog lands in the release commit:
//
//   node .github/scripts/changelog.js check         fails if nothing is unreleased
//   node .github/scripts/changelog.js release       adds a <version> - <date> heading
//   node .github/scripts/changelog.js notes 0.1.30  prints the entries of 0.1.30
import { readFileSync, writeFileSync } from 'node:fs'

const file = new URL('../../changelog.md', import.meta.url)
const changelog = readFileSync(file, 'utf8')
const [command, version = process.env.npm_package_version] =
  process.argv.slice(2)

// The entries below a version heading, up to the next heading
const entries = name => {
  const start = changelog.search(
    new RegExp(`^## ${name.replaceAll('.', '\\.')}( - .*)?$`, 'm')
  )
  if (start === -1) return ''

  const section = changelog.slice(changelog.indexOf('\n', start))
  const end = section.search(/\n## /)
  return (end === -1 ? section : section.slice(0, end)).trim()
}

if (command === 'check') {
  if (!entries('Unreleased')) {
    console.error('changelog.md has no Unreleased entries to release')
    process.exit(1)
  }
} else if (command === 'release') {
  const date = new Date().toISOString().slice(0, 10)
  writeFileSync(
    file,
    changelog.replace(
      '\n## Unreleased\n',
      `\n## Unreleased\n\n## ${version} - ${date}\n`
    )
  )
} else if (command === 'notes') {
  console.log(entries(version))
} else {
  console.error(
    'Usage: changelog.js check | release [version] | notes [version]'
  )
  process.exit(1)
}
