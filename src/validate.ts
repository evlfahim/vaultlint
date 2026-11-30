import type { ParsedNote, Vault } from './parser.js';

export type FieldType = 'string' | 'number' | 'boolean' | 'date' | 'list' | 'any';

export interface FieldRule {
  type: FieldType;
  required?: boolean;
}

export interface FolderRule {
  /** Folder prefix (posix, no trailing slash), e.g. "projects" */
  folder: string;
  required?: Record<string, FieldType>;
  types?: Record<string, FieldType>;
}

export interface FrontmatterSchema {
  /** Global required fields */
  required?: Record<string, FieldType>;
  /** Global type constraints (optional fields) */
  types?: Record<string, FieldType>;
  /** Per-folder overrides/additions */
  folders?: FolderRule[];
}

export interface FrontmatterIssue {
  kind: 'missing-frontmatter' | 'frontmatter-error' | 'missing-field' | 'wrong-type';
  path: string;
  field?: string;
  message: string;
}

function checkType(value: unknown, type: FieldType): boolean {
  switch (type) {
    case 'any':
      return true;
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'date':
      if (value instanceof Date) return true;
      if (typeof value === 'string') return !Number.isNaN(Date.parse(value));
      return false;
    case 'list':
      return Array.isArray(value);
    default:
      return false;
  }
}

function folderOf(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx >= 0 ? path.slice(0, idx) : '';
}

function rulesFor(note: ParsedNote, schema: FrontmatterSchema): { required: Record<string, FieldType>; types: Record<string, FieldType> } {
  const required: Record<string, FieldType> = { ...(schema.required ?? {}) };
  const types: Record<string, FieldType> = { ...(schema.types ?? {}) };
  const folder = folderOf(note.path);
  for (const rule of schema.folders ?? []) {
    const f = rule.folder.replace(/\/+$/, '');
    if (folder === f || folder.startsWith(f + '/')) {
      Object.assign(required, rule.required ?? {});
      Object.assign(types, rule.types ?? {});
    }
  }
  return { required, types };
}

export function validateFrontmatter(vault: Vault, schema: FrontmatterSchema = {}): FrontmatterIssue[] {
  const issues: FrontmatterIssue[] = [];
  for (const note of vault.notes) {
    if (note.frontmatterError) {
      issues.push({ kind: 'frontmatter-error', path: note.path, message: note.frontmatterError });
      continue;
    }
    const { required, types } = rulesFor(note, schema);
    if (!note.frontmatter) {
      if (Object.keys(required).length > 0) {
        issues.push({ kind: 'missing-frontmatter', path: note.path, message: 'missing frontmatter block' });
        for (const field of Object.keys(required)) {
          issues.push({ kind: 'missing-field', path: note.path, field, message: `missing required field "${field}"` });
        }
      }
      continue;
    }
    for (const field of Object.keys(required)) {
      if (note.frontmatter[field] === undefined || note.frontmatter[field] === null || note.frontmatter[field] === '') {
        issues.push({ kind: 'missing-field', path: note.path, field, message: `missing required field "${field}"` });
      }
    }
    const allTypes = { ...types, ...required };
    for (const [field, type] of Object.entries(allTypes)) {
      const v = note.frontmatter[field];
      if (v === undefined || v === null) continue; // missing handled above
      if (!checkType(v, type)) {
        issues.push({
          kind: 'wrong-type',
          path: note.path,
          field,
          message: `field "${field}" should be ${type}, got ${Array.isArray(v) ? 'list' : typeof v}`,
        });
      }
    }
  }
  return issues;
}
