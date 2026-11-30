// The pages every site-wide test visits, relative to public/. The dead pages come from the registry,
// so a new entry is covered without editing a test.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './helpers.js';

const registry = JSON.parse(readFileSync(join(root, 'data', 'registry.json'), 'utf8'));
export const DEAD_PAGES = registry.apis.map((a) => `dead/${a.id}/index.html`);
export const PAGES = ['index.html', 'examples.html', 'graveyard.html', ...DEAD_PAGES];
