import { defineConfig } from 'vite-plus';
import { checkTasks } from '@magicians/config/check-tasks';
import { fmt } from '@magicians/config/format';
import { lint } from '@magicians/config/lint';

const checks = checkTasks(import.meta.dirname, {
  build: 'nuxt build .playground',
  typecheck: 'nuxt typecheck .playground',
  test: {},
  lint: 'vp lint',
});

/**
 * The task that writes the playground's `.nuxt`, where the lint's types and the reference read
 * their tsconfig. The cache can't restore `.nuxt`, so it runs each time.
 */
const prepared = ['prepare:playground'];

/**
 * This package's checks, as Vite Tasks cached on what they read, and its lint and format rules.
 * Its tasks, not an install, prepare the playground, since a site's install of the layer has no
 * devDependencies, and the playground loads one.
 */
export default defineConfig({
  lint,
  fmt,
  run: {
    tasks: {
      ...checks,
      'prepare:playground': { command: 'nuxt prepare .playground', cache: false },
      lint: { ...checks.lint, dependsOn: prepared },
      'docs:reference': { command: 'typedoc', cache: false, dependsOn: prepared },
    },
  },
});
