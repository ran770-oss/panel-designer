import { writeFileSync } from 'node:fs';
import { buildTemplates } from './template-builders';

const list = buildTemplates();
for (const t of list) {
  writeFileSync(new URL(`../src/templates/${t.id}.json`, import.meta.url), JSON.stringify(t, null, 1));
}
console.log(list.length, 'templates');
