import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const serverPort = Number(process.env.PORT || 43594);

function hashFileShort(filePath: string): string {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex').slice(0, 8);
}

function collectVersionedAssetHashes(publicRoot: string): {
  hashes: Record<string, string>;
  buildHash: string;
} {
  const entries: Array<[string, string]> = [];

  const scanModelsDir = (dir: string): void => {
    if (!existsSync(dir)) return;
    for (const dirent of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, dirent.name);
      if (dirent.isDirectory()) {
        scanModelsDir(full);
      } else if (dirent.isFile()) {
        const ext = extname(dirent.name).toLowerCase();
        if (ext === '.glb' || ext === '.json') {
          const webPath = '/' + relative(publicRoot, full).split(sep).join('/');
          entries.push([webPath, hashFileShort(full)]);
        }
      }
    }
  };

  scanModelsDir(join(publicRoot, 'assets', 'models'));

  const wikiDataPath = join(publicRoot, 'wiki-data.json');
  if (existsSync(wikiDataPath)) {
    entries.push(['/wiki-data.json', hashFileShort(wikiDataPath)]);
  }

  entries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

  const hashes: Record<string, string> = {};
  const combined = createHash('sha256');
  for (const [webPath, digest] of entries) {
    hashes[webPath] = digest;
    combined.update(`${webPath}=${digest}\n`);
  }
  const buildHash = entries.length > 0 ? combined.digest('hex').slice(0, 8) : 'dev';

  return { hashes, buildHash };
}

export default defineConfig(() => {
  const publicRoot = resolve(rootDir, 'public');
  const { hashes, buildHash } = collectVersionedAssetHashes(publicRoot);

  return {
    publicDir: 'public',
    define: {
      __OSRS_ASSET_HASHES__: JSON.stringify(hashes),
      __OSRS_BUILD_HASH__: JSON.stringify(buildHash),
    },
    server: {
      host: true,
      port: 5174,
      strictPort: true,
      proxy: {
        '/ws': {
          target: `ws://127.0.0.1:${serverPort}`,
          ws: true,
          changeOrigin: true,
        },
        '/api': {
          target: `http://127.0.0.1:${serverPort}`,
          changeOrigin: true,
        },
      },
    },
    build: {
      outDir: 'dist/client',
      emptyOutDir: true,
      target: 'es2022',
      sourcemap: false,
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        input: {
          main: resolve(rootDir, 'index.html'),
          play: resolve(rootDir, 'play.html'),
          wiki: resolve(rootDir, 'wiki.html'),
        },
        output: {
          manualChunks: {
            pixi: ['pixi.js'],
            pixi3d: ['@pixi/3d', '@pixi/3d/extras'],
          },
        },
      },
    },
  };
});
