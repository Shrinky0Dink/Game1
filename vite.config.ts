import { defineConfig } from 'vitest/config';

// GitHub Pages serves this project from https://<owner>.github.io/<repository>/
// so the built files need that repository name in front of every address.
// GitHub Actions tells us the real name; "Game1" is the fallback.
const repository = process.env.GITHUB_REPOSITORY?.split('/')[1] ?? 'Game1';

export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? `/${repository}/` : '/',
  build: { chunkSizeWarningLimit: 2000 }, // Phaser is one large library
  test: { include: ['tests/**/*.test.ts'] },
}));
