import path from 'path';
import { findHexViolationsInString, scanDirectoryForHexViolations } from '../lintTheme';

describe('Hex Literal Lint Rule (T1.5)', () => {
  it('deliberately fails when a hex literal is found in a sample component code snippet', () => {
    const badCode = `
      import { View } from 'react-native';
      export function BadWidget() {
        return <View style={{ backgroundColor: '#FF5733' }} />;
      }
    `;
    const violations = findHexViolationsInString(badCode, 'BadWidget.tsx');
    expect(violations.length).toBeGreaterThan(0);
    expect(violations[0].match).toBe('#FF5733');
    expect(violations[0].file).toBe('BadWidget.tsx');
  });

  it('verifies that ZERO hex literals exist outside src/theme in the app codebase', () => {
    const projectRoot = path.resolve(__dirname, '../../../');
    const appDir = path.join(projectRoot, 'app');
    const srcDir = path.join(projectRoot, 'src');
    const themeDir = path.join(projectRoot, 'src', 'theme');

    const appViolations = scanDirectoryForHexViolations(appDir, themeDir);
    const srcViolations = scanDirectoryForHexViolations(srcDir, themeDir);

    const allViolations = [...appViolations, ...srcViolations];

    if (allViolations.length > 0) {
      const summary = allViolations
        .map((v) => `  ${v.file}:${v.line} -> ${v.match}`)
        .join('\n');
      throw new Error(`Found hex literals outside src/theme/:\n${summary}`);
    }

    expect(allViolations).toHaveLength(0);
  });
});
