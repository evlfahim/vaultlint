import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { FrontmatterSchema } from './validate.js';

export interface VaultLintConfig {
  frontmatter?: FrontmatterSchema;
}

export const CONFIG_FILE = '.vaultlint.json';

export function loadConfig(vaultPath: string): VaultLintConfig {
  const p = join(vaultPath, CONFIG_FILE);
  if (!existsSync(p)) return {};
  const raw = readFileSync(p, 'utf8');
  const parsed = JSON.parse(raw) as VaultLintConfig;
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${CONFIG_FILE}: expected a JSON object`);
  }
  return parsed;
}

export function configPath(vaultPath: string): string {
  return join(vaultPath, CONFIG_FILE);
}
