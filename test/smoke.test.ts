import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const vault = join(__dirname, 'fixtures', 'vault');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((e) => {
    const p = join(dir, e);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

describe('fixture vault', () => {
  it('contains markdown notes', () => {
    const md = walk(vault).filter((f) => f.endsWith('.md'));
    expect(md.length).toBeGreaterThanOrEqual(5);
    const welcome = readFileSync(join(vault, 'notes', 'welcome.md'), 'utf8');
    expect(welcome).toContain('[[projects/alpha]]');
  });
});
