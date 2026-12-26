import { cp, rm } from 'node:fs/promises';
import { basename } from 'node:path';
const output = new URL('./dist/', import.meta.url);
await rm(output, { recursive: true, force: true });
await cp(new URL('./frontend/', import.meta.url), output, {
  recursive: true,
  filter: source => !['.DS_Store', 'test-fixtures'].includes(basename(source)),
});
