import { copyFile, readFile, writeFile } from 'node:fs/promises'

// The standalone copy travels with its embedded library and font notices.
const packages = ['three', 'lucide', '@fontsource/barlow-condensed', '@fontsource-variable/inter']
const notices = await Promise.all(
  packages.map(async (name) => {
    const license = await readFile('node_modules/' + name + '/LICENSE', 'utf8')
    return name + '\n\n' + license.trim()
  }),
)
const marker = '<!-- Beutsche Dahn third-party notices'
const page = (await readFile('dist/index.html', 'utf8')).split(marker)[0].trimEnd()
const text = notices.join('\n\n').replaceAll('-->', '-- >')
await writeFile('dist/index.html', page + '\n' + marker + '\n\n' + text + '\n-->\n')
await copyFile('dist/index.html', 'Beutsche Dahn.html')
