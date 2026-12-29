import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

const publicShell = ['index.html', 'offline.html', 'manifest.webmanifest', 'favicon.svg', 'favicon.ico', 'placeholder.svg', 'icons/mox-192.png', 'icons/mox-512.png', 'icons/mox-maskable.png', 'icons/apple-touch-icon.png'];
const allowedStatic = /\.(?:js|css|woff2?|ttf|png|jpe?g|webp|avif|svg|ico)$/i;
async function list(directory: string, prefix = ''): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  return (await Promise.all(entries.map(entry => entry.isDirectory() ? list(join(directory, entry.name), `${prefix}${entry.name}/`) : `${prefix}${entry.name}`))).flat();
}

export function moxPwa(): Plugin {
  let config: ResolvedConfig;
  return { name: 'mox-static-pwa', apply: 'build', enforce: 'post', configResolved(value) { config = value; },
    async closeBundle() {
      const out = resolve(config.root, config.build.outDir);
      // Only the initial document's assets belong to the shell. Lazy routes
      // and playback libraries should never be downloaded at installation.
      const html = await readFile(join(out, 'index.html'), 'utf8');
      const assets = (await list(join(out, config.build.assetsDir), `${config.build.assetsDir}/`))
        .filter(name => allowedStatic.test(name) && html.includes(`"/${name}"`));
      const files = [...publicShell, ...assets].sort();
      const template = await readFile(resolve(config.root, 'build/pwa-worker.js'), 'utf8');
      const hash = createHash('sha256').update(template);
      for (const file of files) hash.update(file).update(await readFile(join(out, file)));
      const version = hash.digest('hex').slice(0, 16);
      const worker = template.replace('__MOX_CACHE__', `mox-shell-${version}`).replace('__MOX_FILES__', JSON.stringify(files.map(file => `/${file}`)));
      await writeFile(join(out, 'sw.js'), worker, 'utf8');
    },
  };
}
