import { describe, expect, it } from 'vitest';
import { scanTsxForResidualStrings } from '../src/i18n/__tests__/residualStringScanner';

const fsSpec = 'node:fs';
const fsMod = (await import(/* @vite-ignore */ fsSpec)) as {
  readdirSync: (path: URL) => string[];
  readFileSync: (path: URL, enc: string) => string;
};

const componentsDirUrl = new URL('../src/components/', import.meta.url);
const componentFiles = fsMod
  .readdirSync(componentsDirUrl)
  .filter((name) => name.endsWith('.tsx'))
  .sort();

const targetFiles = [
  {
    label: 'src/App.tsx',
    url: new URL('../src/App.tsx', import.meta.url),
  },
  ...componentFiles.map((name) => ({
    label: `src/components/${name}`,
    url: new URL(`../src/components/${name}`, import.meta.url),
  })),
];

describe('Tier 1: Component i18n coverage & zero residual English UI strings', () => {
  it('discovers src/App.tsx and all 35 src/components/*.tsx files (36 total)', () => {
    expect(targetFiles.length).toBe(36);
  });

  for (const target of targetFiles) {
    it(`${target.label} binds i18n context and contains zero residual hardcoded English UI strings`, () => {
      const sourceText = fsMod.readFileSync(target.url, 'utf8');
      const result = scanTsxForResidualStrings(target.label, sourceText);

      const formattedFindings = result.findings
        .map((f) => `  - ${f.line}:${f.column} [${f.kind}] ${JSON.stringify(f.text)} :: ${f.snippet}`)
        .join('\n');

      expect(
        result.hasI18nBinding,
        `${target.label} does not reference useUiPreferences or UiPreferencesContext`
      ).toBe(true);

      expect(
        result.findings,
        `${target.label} has ${result.findings.length} residual hardcoded English UI string(s):\n${formattedFindings}`
      ).toEqual([]);
    });
  }
});
