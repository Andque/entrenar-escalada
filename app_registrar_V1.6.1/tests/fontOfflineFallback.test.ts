// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import fs from 'fs';
import path from 'path';
import {
  initFontOfflineFallback,
  getFontOfflineStatus,
  evaluateFontStatus,
  checkFontAvailability,
  tagMaterialSymbolElements
} from '../src/utils/fontOfflineFallback';
import { AppIcon } from '../src/components/AppIcon';

describe('Font Offline Fallback & Material Symbols Placeholder Suite', () => {
  const originalOnLine = navigator.onLine;

  const setOnLine = (val: boolean) => {
    Object.defineProperty(navigator, 'onLine', {
      value: val,
      configurable: true,
      writable: true,
    });
  };

  const setFontsMock = (checkMock: (font: string) => boolean, loadMock?: () => Promise<any>) => {
    Object.defineProperty(document, 'fonts', {
      value: {
        check: vi.fn(checkMock),
        load: vi.fn(loadMock || (() => Promise.resolve([]))),
        ready: Promise.resolve(),
      },
      configurable: true,
      writable: true,
    });
  };

  beforeEach(() => {
    document.documentElement.className = '';
    document.body.innerHTML = '';
    setOnLine(true);
    setFontsMock(() => false);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    document.documentElement.className = '';
    document.body.innerHTML = '';
    setOnLine(originalOnLine);
  });

  it('correctly tags .material-symbols-outlined elements with data-icon attribute based on text content', () => {
    document.body.innerHTML = `
      <div id="test-container">
        <span class="material-symbols-outlined">landscape</span>
        <span class="material-symbols-outlined" data-icon="pre-existing">close</span>
        <span class="material-symbols-outlined">   delete   </span>
        <span class="other-class">not-an-icon</span>
      </div>
    `;

    tagMaterialSymbolElements(document.body);

    const icons = document.querySelectorAll('.material-symbols-outlined');
    expect(icons[0].getAttribute('data-icon')).toBe('landscape');
    expect(icons[1].getAttribute('data-icon')).toBe('pre-existing'); // preserves existing
    expect(icons[2].getAttribute('data-icon')).toBe('delete'); // trimmed
  });

  it('detects when offline and font is not loaded, activating fallback mode and applying CSS classes', async () => {
    setOnLine(false);
    setFontsMock(() => false);

    const status = await evaluateFontStatus();

    expect(status.isOnline).toBe(false);
    expect(status.isFontLoaded).toBe(false);
    expect(status.isFallbackActive).toBe(true);
    expect(document.documentElement.classList.contains('font-symbols-offline-fallback')).toBe(true);
    expect(document.documentElement.classList.contains('font-symbols-loaded')).toBe(false);
  });

  it('detects when offline but local font IS cached, preventing unnecessary fallback', async () => {
    setOnLine(false);
    setFontsMock((fontStr: string) => fontStr.includes('Material Symbols Outlined'));

    const status = await evaluateFontStatus();

    expect(status.isOnline).toBe(false);
    expect(status.isFontLoaded).toBe(true);
    expect(status.isFallbackActive).toBe(false);
    expect(document.documentElement.classList.contains('font-symbols-offline-fallback')).toBe(false);
    expect(document.documentElement.classList.contains('font-symbols-loaded')).toBe(true);
  });

  it('transitions from offline fallback to loaded state when font loads upon reconnection', async () => {
    // 1. Initial offline state without font
    setOnLine(false);
    const checkFn = vi.fn().mockReturnValue(false);
    setFontsMock(checkFn);

    await evaluateFontStatus();
    expect(document.documentElement.classList.contains('font-symbols-offline-fallback')).toBe(true);

    // 2. Reconnected and font becomes loaded
    setOnLine(true);
    checkFn.mockReturnValue(true);

    await evaluateFontStatus();
    expect(document.documentElement.classList.contains('font-symbols-offline-fallback')).toBe(false);
    expect(document.documentElement.classList.contains('font-symbols-loaded')).toBe(true);
  });

  it('handles checkFontAvailability timeout gracefully when font fails to load', async () => {
    setFontsMock(
      () => false,
      () => new Promise((resolve) => setTimeout(resolve, 5000))
    );

    // Should time out and return false rather than hanging
    const isAvailable = await checkFontAvailability(50);
    expect(isAvailable).toBe(false);
  });

  describe('Priority Offline Icons Suite (Lucide & SVG Fallbacks)', () => {
    const requiredPriorityIcons = [
      'search',
      'photo_camera',
      'location_on',
      'map',
      'route',
      'settings',
      'add',
      'close',
      'warning',
      'event_upcoming',
      'upload',
      'cloud_off',
    ];

    it.each(requiredPriorityIcons)('renders %s as an SVG icon without plain text leakage', (iconName) => {
      const renderedHtml = renderToString(React.createElement(AppIcon, { name: iconName }));

      // Must be an SVG element from Lucide/SVG, never raw text node
      expect(renderedHtml).toContain('<svg');
      expect(renderedHtml).not.toContain(`>${iconName}<`);
    });

    it('renders photo_camera specifically as a real camera icon (not a person/avatar)', () => {
      const renderedCameraHtml = renderToString(React.createElement(AppIcon, { name: 'photo_camera' }));

      // Must render SVG camera
      expect(renderedCameraHtml).toContain('<svg');
      // Lucide Camera SVG contains circle for the camera lens and camera body path/rect
      expect(renderedCameraHtml).toContain('circle');

      // Verify that CSS mask for photo_camera in index.css is also a camera (starts with M9 2L7.17 4H4c...)
      const cssContent = fs.readFileSync(path.join(process.cwd(), 'src/index.css'), 'utf-8');
      const cameraRuleMatch = cssContent.match(/\[data-icon="photo_camera"\][\s\S]*?mask-image:[^;]+/);
      expect(cameraRuleMatch).not.toBeNull();
      const cameraRule = cameraRuleMatch![0];
      
      // Must NOT contain the old person/user avatar path: M12 12c2.21
      expect(cameraRule).not.toContain('M12 12c2.21 0 4-1.79');
      // Must contain camera path
      expect(cameraRule).toContain('M9 2L7.17 4H4c');
    });

    it('verifies that all 12 priority icons are defined with CSS fallback masks in index.css', () => {
      const cssContent = fs.readFileSync(path.join(process.cwd(), 'src/index.css'), 'utf-8');

      for (const icon of requiredPriorityIcons) {
        const hasRule = cssContent.includes(`data-icon="${icon}"`);
        expect(hasRule, `Expected index.css to have fallback mask rule for data-icon="${icon}"`).toBe(true);
      }
    });

    it('ensures font failure fallback hides text completely when font-symbols-offline-fallback class is active', () => {
      const cssContent = fs.readFileSync(path.join(process.cwd(), 'src/index.css'), 'utf-8');

      // In offline fallback mode, font-size must be 0 and color transparent to prevent text leakage
      expect(cssContent).toContain('font-size: 0 !important;');
      expect(cssContent).toContain('color: transparent !important;');
      expect(cssContent).toContain('letter-spacing: -9999px !important;');
    });
  });
});

