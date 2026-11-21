import fs from 'fs';
import path from 'path';

export interface HexViolation {
  file: string;
  line: number;
  match: string;
}

export function findHexViolationsInString(content: string, file = 'unknown'): HexViolation[] {
  const HEX_REGEX = /#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
  const lines = content.split('\n');
  const violations: HexViolation[] = [];

  lines.forEach((lineText, idx) => {
    // Ignore comments that explicitly mention hex in prose or disabled rules
    const matches = lineText.match(HEX_REGEX);
    if (matches) {
      matches.forEach((match) => {
        violations.push({ file, line: idx + 1, match });
      });
    }
  });

  return violations;
}

export function scanDirectoryForHexViolations(
  dir: string,
  allowedThemeDir: string,
): HexViolation[] {
  const violations: HexViolation[] = [];

  function walk(currentDir: string) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        if (
          entry.name === 'node_modules' ||
          entry.name === '.git' ||
          entry.name === '.expo' ||
          entry.name === 'dist' ||
          entry.name === 'coverage' ||
          fullPath === allowedThemeDir ||
          fullPath.startsWith(allowedThemeDir + path.sep)
        ) {
          continue;
        }
        walk(fullPath);
      } else if (
        entry.isFile() &&
        (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx') || entry.name.endsWith('.js')) &&
        !entry.name.includes('noHexOutsideTheme.test') &&
        !entry.name.includes('lintTheme')
      ) {
        const content = fs.readFileSync(fullPath, 'utf8');
        const fileViolations = findHexViolationsInString(content, fullPath);
        violations.push(...fileViolations);
      }
    }
  }

  walk(dir);
  return violations;
}
