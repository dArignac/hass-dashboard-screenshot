import { describe, it, expect, afterAll, vi } from 'vitest';
import { chromium, type Browser } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import { applyKioskMode, DashboardBrowser } from '../src/browser.js';
import { loadConfig } from '../src/config.js';

describe('Browser Kiosk Mode with Snapshot HTML', () => {
  let browser: Browser | null = null;

  afterAll(async () => {
    if (browser) {
      await browser.close();
    }
  });

  it('hides top header, sidebar drawer, and resets view padding on real Home Assistant DOM', async () => {
    const haHtmlPath = path.resolve('ha.html');
    if (!fs.existsSync(haHtmlPath)) {
      return;
    }

    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
    });
    const page = await context.newPage();

    await page.goto(`file://${haHtmlPath}`);

    // Verify elements exist before kiosk mode
    const beforeState = await page.evaluate(() => {
      const ha = document.querySelector('home-assistant');
      const main = ha?.shadowRoot?.querySelector('home-assistant-main');
      const drawer = main?.shadowRoot?.querySelector('ha-drawer');
      const sidebarShell = drawer?.shadowRoot?.querySelector('.sidebar-shell');
      const panelResolver = drawer?.querySelector('partial-panel-resolver');
      const panelLovelace = panelResolver?.querySelector('ha-panel-lovelace');
      const huiRoot = panelLovelace?.shadowRoot?.querySelector('hui-root');
      const header = huiRoot?.shadowRoot?.querySelector('.header');

      return {
        headerDisplay: header ? window.getComputedStyle(header).display : null,
        sidebarShellDisplay: sidebarShell ? window.getComputedStyle(sidebarShell).display : null,
      };
    });

    expect(beforeState.headerDisplay).toBe('block');
    expect(beforeState.sidebarShellDisplay).toBe('block');

    // Apply kiosk mode
    await applyKioskMode(page);

    // Verify elements are hidden after kiosk mode
    const afterState = await page.evaluate(() => {
      const ha = document.querySelector('home-assistant');
      const main = ha?.shadowRoot?.querySelector('home-assistant-main');
      const drawer = main?.shadowRoot?.querySelector('ha-drawer');
      const sidebarShell = drawer?.shadowRoot?.querySelector('.sidebar-shell');
      const sidebar = drawer?.querySelector('ha-sidebar');
      const panelResolver = drawer?.querySelector('partial-panel-resolver');
      const panelLovelace = panelResolver?.querySelector('ha-panel-lovelace');
      const huiRoot = panelLovelace?.shadowRoot?.querySelector('hui-root');
      const header = huiRoot?.shadowRoot?.querySelector('.header');

      return {
        headerDisplay: header ? window.getComputedStyle(header).display : null,
        sidebarShellDisplay: sidebarShell ? window.getComputedStyle(sidebarShell).display : null,
        sidebarDisplay: sidebar ? window.getComputedStyle(sidebar).display : null,
      };
    });

    expect(afterState.headerDisplay).toBe('none');
    expect(afterState.sidebarShellDisplay).toBe('none');
    expect(afterState.sidebarDisplay).toBe('none');
  });
});

describe('DashboardBrowser Cache Disabling Configuration', () => {
  it('configures launch args, context options, and CDP when disableCache is true', async () => {
    const mockCDP = {
      send: vi.fn().mockResolvedValue(undefined),
    };
    const mockPage = {
      isClosed: vi.fn().mockReturnValue(false),
      close: vi.fn().mockResolvedValue(undefined),
      goto: vi.fn().mockResolvedValue(undefined),
      waitForSelector: vi.fn().mockResolvedValue(undefined),
      waitForTimeout: vi.fn().mockResolvedValue(undefined),
      evaluate: vi.fn().mockResolvedValue(undefined),
      screenshot: vi.fn().mockResolvedValue(Buffer.from('fake-screenshot')),
      url: vi.fn().mockReturnValue('http://ha.local:8123/lovelace/0'),
    };
    const mockContext = {
      addInitScript: vi.fn().mockResolvedValue(undefined),
      newPage: vi.fn().mockResolvedValue(mockPage),
      route: vi.fn().mockResolvedValue(undefined),
      newCDPSession: vi.fn().mockResolvedValue(mockCDP),
      close: vi.fn().mockResolvedValue(undefined),
    };
    const mockBrowser = {
      newContext: vi.fn().mockResolvedValue(mockContext),
      close: vi.fn().mockResolvedValue(undefined),
    };

    const launchSpy = vi.spyOn(chromium, 'launch').mockResolvedValue(mockBrowser as unknown as Browser);

    const config = loadConfig({
      HA_URL: 'http://ha.local:8123',
      HA_TOKEN: 'test-token',
      DISABLE_CACHE: 'true',
    });

    const dashboardBrowser = new DashboardBrowser({ config });
    const screenshot = await dashboardBrowser.captureScreenshot();

    expect(screenshot).toBeInstanceOf(Buffer);
    expect(launchSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        args: expect.arrayContaining(['--disable-http-cache']),
      })
    );
    expect(mockBrowser.newContext).toHaveBeenCalledWith(
      expect.objectContaining({
        serviceWorkers: 'block',
        extraHTTPHeaders: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
        },
      })
    );
    expect(mockContext.route).toHaveBeenCalledWith('**/*', expect.any(Function));
    expect(mockContext.newCDPSession).toHaveBeenCalledWith(mockPage);
    expect(mockCDP.send).toHaveBeenCalledWith('Network.enable');
    expect(mockCDP.send).toHaveBeenCalledWith('Network.setCacheDisabled', { cacheDisabled: true });

    await dashboardBrowser.cleanup();
    launchSpy.mockRestore();
  });

  it('does not apply cache disabling options when disableCache is false', async () => {
    const mockPage = {
      isClosed: vi.fn().mockReturnValue(false),
      close: vi.fn().mockResolvedValue(undefined),
      goto: vi.fn().mockResolvedValue(undefined),
      waitForSelector: vi.fn().mockResolvedValue(undefined),
      waitForTimeout: vi.fn().mockResolvedValue(undefined),
      evaluate: vi.fn().mockResolvedValue(undefined),
      screenshot: vi.fn().mockResolvedValue(Buffer.from('fake-screenshot')),
      url: vi.fn().mockReturnValue('http://ha.local:8123/lovelace/0'),
    };
    const mockContext = {
      addInitScript: vi.fn().mockResolvedValue(undefined),
      newPage: vi.fn().mockResolvedValue(mockPage),
      route: vi.fn().mockResolvedValue(undefined),
      newCDPSession: vi.fn().mockResolvedValue({ send: vi.fn() }),
      close: vi.fn().mockResolvedValue(undefined),
    };
    const mockBrowser = {
      newContext: vi.fn().mockResolvedValue(mockContext),
      close: vi.fn().mockResolvedValue(undefined),
    };

    const launchSpy = vi.spyOn(chromium, 'launch').mockResolvedValue(mockBrowser as unknown as Browser);

    const config = loadConfig({
      HA_URL: 'http://ha.local:8123',
      HA_TOKEN: 'test-token',
      DISABLE_CACHE: 'false',
    });

    const dashboardBrowser = new DashboardBrowser({ config });
    await dashboardBrowser.captureScreenshot();

    expect(launchSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        args: expect.not.arrayContaining(['--disable-http-cache']),
      })
    );
    expect(mockBrowser.newContext).toHaveBeenCalledWith(
      expect.not.objectContaining({
        serviceWorkers: 'block',
      })
    );
    expect(mockContext.route).not.toHaveBeenCalled();
    expect(mockContext.newCDPSession).not.toHaveBeenCalled();

    await dashboardBrowser.cleanup();
    launchSpy.mockRestore();
  });
});
