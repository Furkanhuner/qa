import { chromium, type Browser, type Page } from 'playwright';
import { DEFAULT_STEP_TIMEOUT_MS, NAVIGATION_TIMEOUT_MS } from './constants';
import type { RunSession, RunSessionFactory, StepRunner } from './step-runner';

/**
 * The only place this module talks to a real browser. Kept deliberately
 * thin — all branching/decision logic lives in the pure, testable
 * executeStep dispatcher (step-runner.ts); this class just translates each
 * StepRunner method into the equivalent Playwright call.
 */
class PlaywrightStepRunner implements StepRunner {
  constructor(private readonly page: Page) {}

  async navigate(url: string, timeoutMs: number): Promise<void> {
    await this.page.goto(url, { timeout: timeoutMs });
  }

  async fill(selector: string, value: string, timeoutMs: number): Promise<void> {
    await this.page.locator(selector).fill(value, { timeout: timeoutMs });
  }

  async click(selector: string, timeoutMs: number): Promise<void> {
    await this.page.locator(selector).click({ timeout: timeoutMs });
  }

  async select(selector: string, value: string, timeoutMs: number): Promise<void> {
    await this.page.locator(selector).selectOption(value, { timeout: timeoutMs });
  }

  async hover(selector: string, timeoutMs: number): Promise<void> {
    await this.page.locator(selector).hover({ timeout: timeoutMs });
  }

  async waitFor(selector: string, timeoutMs: number): Promise<void> {
    await this.page.locator(selector).waitFor({ timeout: timeoutMs });
  }

  async assertVisible(selector: string, timeoutMs: number): Promise<void> {
    await this.page.locator(selector).waitFor({ state: 'visible', timeout: timeoutMs });
  }

  async assertText(selector: string, expectedText: string, timeoutMs: number): Promise<void> {
    const locator = this.page.locator(selector);
    await locator.waitFor({ timeout: timeoutMs });
    const text = await locator.innerText();
    if (!text.includes(expectedText)) {
      throw new Error(`expected element "${selector}" text to include "${expectedText}", got "${text}"`);
    }
  }

  async assertUrl(expectedUrl: string): Promise<void> {
    const url = this.page.url();
    if (!url.includes(expectedUrl)) {
      throw new Error(`expected page URL to include "${expectedUrl}", got "${url}"`);
    }
  }

  async screenshot(): Promise<Buffer> {
    return this.page.screenshot();
  }
}

export class PlaywrightRunSessionFactory implements RunSessionFactory {
  async create(): Promise<RunSession> {
    const browser: Browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    // Give navigation a generous default so a bare `page.goto` inside
    // PlaywrightStepRunner.navigate always uses the executor's own timeout,
    // not Playwright's built-in 30s default (which happens to match but
    // shouldn't be relied upon implicitly).
    page.setDefaultNavigationTimeout(NAVIGATION_TIMEOUT_MS);
    page.setDefaultTimeout(DEFAULT_STEP_TIMEOUT_MS);

    return {
      runner: new PlaywrightStepRunner(page),
      close: () => browser.close(),
    };
  }
}
