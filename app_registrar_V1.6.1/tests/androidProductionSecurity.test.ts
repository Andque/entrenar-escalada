import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Android Production Build & Security Audit', () => {
  const rootDir = process.cwd();
  const manifestPath = path.join(rootDir, 'android/app/src/main/AndroidManifest.xml');
  const buildGradlePath = path.join(rootDir, 'android/app/build.gradle');
  const proguardRulesPath = path.join(rootDir, 'android/app/proguard-rules.pro');
  const netSecConfigPath = path.join(rootDir, 'android/app/src/main/res/xml/network_security_config.xml');
  const dataExtractionPath = path.join(rootDir, 'android/app/src/main/res/xml/data_extraction_rules.xml');
  const backupRulesPath = path.join(rootDir, 'android/app/src/main/res/xml/backup_rules.xml');
  const stringsPath = path.join(rootDir, 'android/app/src/main/res/values/strings.xml');
  const gitignorePath = path.join(rootDir, '.gitignore');
  const androidGitignorePath = path.join(rootDir, 'android/.gitignore');

  it('1. AndroidManifest must enforce usesCleartextTraffic="false"', () => {
    const manifest = fs.readFileSync(manifestPath, 'utf8');
    expect(manifest).toContain('android:usesCleartextTraffic="false"');
    expect(manifest).not.toContain('android:usesCleartextTraffic="true"');
  });

  it('2. AndroidManifest must remove requestLegacyExternalStorage', () => {
    const manifest = fs.readFileSync(manifestPath, 'utf8');
    expect(manifest).not.toContain('android:requestLegacyExternalStorage');
  });

  it('3. AndroidManifest must set allowBackup="false" and reference extraction rules', () => {
    const manifest = fs.readFileSync(manifestPath, 'utf8');
    expect(manifest).toContain('android:allowBackup="false"');
    expect(manifest).toContain('android:dataExtractionRules="@xml/data_extraction_rules"');
    expect(manifest).toContain('android:fullBackupContent="@xml/backup_rules"');
  });

  it('4. Network Security Config must deny all cleartext traffic across all domains', () => {
    expect(fs.existsSync(netSecConfigPath)).toBe(true);
    const netSec = fs.readFileSync(netSecConfigPath, 'utf8');
    expect(netSec).toContain('<base-config cleartextTrafficPermitted="false">');
    expect(netSec).toContain('<certificates src="system" />');
  });

  it('5. Data Extraction & Backup Rules must exclude sensitive databases, preferences, and files', () => {
    expect(fs.existsSync(dataExtractionPath)).toBe(true);
    expect(fs.existsSync(backupRulesPath)).toBe(true);
    const dataExt = fs.readFileSync(dataExtractionPath, 'utf8');
    const backupRules = fs.readFileSync(backupRulesPath, 'utf8');

    expect(dataExt).toContain('<exclude domain="database" />');
    expect(dataExt).toContain('<exclude domain="sharedpref" />');
    expect(dataExt).toContain('<exclude domain="file" />');

    expect(backupRules).toContain('<exclude domain="database" />');
    expect(backupRules).toContain('<exclude domain="sharedpref" />');
    expect(backupRules).toContain('<exclude domain="file" />');
  });

  it('6. Legacy storage permissions must be completely removed', () => {
    const manifest = fs.readFileSync(manifestPath, 'utf8');
    expect(manifest).not.toContain('android.permission.READ_EXTERNAL_STORAGE');
    expect(manifest).not.toContain('android.permission.WRITE_EXTERNAL_STORAGE');
  });

  it('7. Location permissions must be minimal, foreground-only, and justified in strings.xml', () => {
    const manifest = fs.readFileSync(manifestPath, 'utf8');
    expect(manifest).toContain('android.permission.ACCESS_FINE_LOCATION');
    expect(manifest).toContain('android.permission.ACCESS_COARSE_LOCATION');
    // Background location must NOT be requested to avoid privacy violations
    expect(manifest).not.toContain('android.permission.ACCESS_BACKGROUND_LOCATION');

    const strings = fs.readFileSync(stringsPath, 'utf8');
    expect(strings).toContain('location_fine_rationale');
    expect(strings).toContain('location_coarse_rationale');
    expect(strings).toContain('health_connect_rationale');
  });

  it('8. Android App Links must be verified with autoVerify="true" for production domain', () => {
    const manifest = fs.readFileSync(manifestPath, 'utf8');
    expect(manifest).toContain('android:autoVerify="true"');
    expect(manifest).toContain('android:host="alpinetracker.app"');
  });

  it('9. build.gradle must enable R8/ProGuard minification, resource shrinking, and release signing', () => {
    const gradle = fs.readFileSync(buildGradlePath, 'utf8');
    expect(gradle).toContain('minifyEnabled true');
    expect(gradle).toContain('shrinkResources true');
    expect(gradle).toContain('signingConfigs');
    expect(gradle).toContain('release {');
  });

  it('10. proguard-rules.pro must strip Logcat PII logs and preserve Capacitor + Plugins', () => {
    const proguard = fs.readFileSync(proguardRulesPath, 'utf8');
    expect(proguard).toContain('class android.util.Log');
    expect(proguard).toContain('com.alpinetracker.app.HealthConnectPlugin');
    expect(proguard).toContain('com.alpinetracker.app.FileLinkerPlugin');
    expect(proguard).toContain('com.getcapacitor');
  });

  it('11. Keystores and secrets must be ignored in both root and android .gitignore', () => {
    const rootGitignore = fs.readFileSync(gitignorePath, 'utf8');
    const androidGitignore = fs.readFileSync(androidGitignorePath, 'utf8');

    expect(rootGitignore).toContain('*.jks');
    expect(rootGitignore).toContain('*.keystore');
    expect(rootGitignore).toContain('keystore.properties');

    expect(androidGitignore).toContain('*.jks');
    expect(androidGitignore).toContain('*.keystore');
    expect(androidGitignore).toContain('keystore.properties');
  });

  it('12. Packaged Android assets must not include server.cjs or sourcemaps', () => {
    const assetsPublicPath = path.join(rootDir, 'android/app/src/main/assets/public');
    if (fs.existsSync(assetsPublicPath)) {
      const files = fs.readdirSync(assetsPublicPath);
      expect(files).not.toContain('server.cjs');
      expect(files).not.toContain('server.cjs.map');

      const mapFiles = files.filter(f => f.endsWith('.map'));
      expect(mapFiles.length).toBe(0);
    }
  });

  it('13. Public account deletion route must be registered in React router and web URLs', () => {
    const appTsx = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
    expect(appTsx).toContain('path="/delete-account"');
    expect(appTsx).toContain('DeleteAccountPublic');

    const deleteAccountFile = path.join(rootDir, 'src/pages/DeleteAccountPublic.tsx');
    expect(fs.existsSync(deleteAccountFile)).toBe(true);
  });
});
