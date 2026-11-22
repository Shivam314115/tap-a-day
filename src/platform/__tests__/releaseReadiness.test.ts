import * as fs from 'fs';
import * as path from 'path';

describe('Release Readiness and Compliance (T13.4)', () => {
  const rootDir = path.resolve(__dirname, '../../../');

  it('verifies app.json contains complete bundle identifiers, package names, and Android permissions', () => {
    const appJsonPath = path.join(rootDir, 'app.json');
    expect(fs.existsSync(appJsonPath)).toBe(true);

    const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
    expect(appJson.expo.name).toBe('Tap a Day');
    expect(appJson.expo.slug).toBe('tap-a-day');
    expect(appJson.expo.version).toBe('1.0.0');
    expect(appJson.expo.android.package).toBe('com.tapaday.app');
    expect(appJson.expo.ios.bundleIdentifier).toBe('com.tapaday.app');

    const permissions = appJson.expo.android.permissions;
    expect(permissions).toContain('android.permission.CAMERA');
    expect(permissions).toContain('android.permission.RECORD_AUDIO');
    expect(permissions).toContain('android.permission.ACCESS_FINE_LOCATION');
    expect(permissions).toContain('android.permission.POST_NOTIFICATIONS');
  });

  it('verifies eas.json contains development, preview, and production profiles', () => {
    const easJsonPath = path.join(rootDir, 'eas.json');
    expect(fs.existsSync(easJsonPath)).toBe(true);

    const easJson = JSON.parse(fs.readFileSync(easJsonPath, 'utf8'));
    expect(easJson.build.development).toBeDefined();
    expect(easJson.build.preview).toBeDefined();
    expect(easJson.build.production).toBeDefined();
  });

  it('verifies Privacy Policy exists and covers permissions and zero-data-selling principles', () => {
    const privacyPath = path.join(rootDir, 'docs/PRIVACY_POLICY.md');
    expect(fs.existsSync(privacyPath)).toBe(true);

    const content = fs.readFileSync(privacyPath, 'utf8');
    expect(content).toContain('Privacy Policy for Tap a Day');
    expect(content).toContain('Zero Advertising & No Data Selling');
    expect(content).toContain('Permanent Account Deletion');
    expect(content).toContain('CAMERA');
    expect(content).toContain('RECORD_AUDIO');
  });

  it('verifies Google Play Data Safety form document exists and covers data collection', () => {
    const dataSafetyPath = path.join(rootDir, 'docs/DATA_SAFETY_FORM.md');
    expect(fs.existsSync(dataSafetyPath)).toBe(true);

    const content = fs.readFileSync(dataSafetyPath, 'utf8');
    expect(content).toContain('Google Play Store: Data Safety Section Responses');
    expect(content).toContain('encrypted in transit');
    expect(content).toContain('request that their data is deleted');
  });
});
