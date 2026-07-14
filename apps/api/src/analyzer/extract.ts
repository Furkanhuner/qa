import { Logger } from '@nestjs/common';
import { chromium, type Page } from 'playwright';
import { InventoryElementSchema, type InventoryElement } from '@qratix/shared';
import {
  MAX_INVENTORY_ELEMENTS,
  MAX_SCROLL_DISTANCE_PX,
  NAVIGATION_TIMEOUT_MS,
  NETWORKIDLE_TIMEOUT_MS,
  SCROLL_STEP_DELAY_MS,
  TEXT_MAX_LENGTH,
} from './constants';
import { elementScore, hasStrongIdentifier, implicitRole, selectorCandidates, type RawElement } from './selector';

const logger = new Logger('AnalyzerExtract');

/** Thrown for navigation-level failures the controller maps to 422. */
export class NavigationError extends Error {}

/**
 * Extraction is deliberately separate from persistence (the service inserts
 * the result): it owns the whole browser lifecycle and always closes it.
 */
export async function extractInventory(url: string): Promise<InventoryElement[]> {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await navigate(page, url);
    await autoScroll(page);
    const raw = await collectRawElements(page);
    return await resolveElements(page, raw);
  } finally {
    await browser.close();
  }
}

async function navigate(page: Page, url: string): Promise<void> {
  try {
    await page.goto(url, { waitUntil: 'load', timeout: NAVIGATION_TIMEOUT_MS });
  } catch (err) {
    throw new NavigationError(`Could not open ${url}: ${(err as Error).message.split('\n')[0]}`);
  }
  // SPAs may never reach networkidle — fall back to whatever has rendered.
  try {
    await page.waitForLoadState('networkidle', { timeout: NETWORKIDLE_TIMEOUT_MS });
  } catch {
    logger.warn(`networkidle timeout for ${url}; continuing with loaded DOM`);
  }
}

async function autoScroll(page: Page): Promise<void> {
  const viewport = page.viewportSize()?.height ?? 720;
  let scrolled = 0;
  while (scrolled < MAX_SCROLL_DISTANCE_PX) {
    const done = await page.evaluate((step) => {
      const before = window.scrollY;
      window.scrollBy(0, step);
      return window.scrollY === before; // bottom reached
    }, viewport);
    if (done) break;
    scrolled += viewport;
    await page.waitForTimeout(SCROLL_STEP_DELAY_MS);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
}

const INTERACTIVE_SELECTOR = [
  'a[href]',
  'button',
  'input',
  'select',
  'textarea',
  '[role=button]',
  '[role=link]',
  '[role=textbox]',
  '[role=combobox]',
  '[role=checkbox]',
  '[role=radio]',
  '[role=tab]',
  '[role=menuitem]',
  '[onclick]',
  '[contenteditable]',
].join(', ');

function collectRawElements(page: Page): Promise<RawElement[]> {
  return page.evaluate(
    ({ selector, textMax }) => {
      // Runs in the browser: keep self-contained (no imports resolve here).
      const cssPathOf = (el: Element): string => {
        const parts: string[] = [];
        let node: Element | null = el;
        while (node && node.nodeType === 1 && parts.length < 12) {
          const parent: Element | null = node.parentElement;
          if (!parent) {
            parts.unshift(node.tagName.toLowerCase());
            break;
          }
          const index = Array.from(parent.children).indexOf(node) + 1;
          parts.unshift(`${node.tagName.toLowerCase()}:nth-child(${index})`);
          node = parent;
        }
        return parts.join(' > ');
      };

      const isVisible = (el: Element): boolean => {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return false;
        const style = window.getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
      };

      const nodes = Array.from(document.querySelectorAll(selector));
      return nodes.map((el) => {
        const html = el as HTMLElement & { disabled?: boolean };
        const text = (html.innerText ?? html.textContent ?? '').trim().slice(0, textMax);
        return {
          tag: el.tagName.toLowerCase(),
          id: el.id || undefined,
          name: el.getAttribute('name') || undefined,
          dataTest: el.getAttribute('data-test') || undefined,
          dataTestId: el.getAttribute('data-testid') || undefined,
          dataCy: el.getAttribute('data-cy') || undefined,
          role: el.getAttribute('role') || undefined,
          typeAttr: el.getAttribute('type') || undefined,
          placeholder: el.getAttribute('placeholder') || undefined,
          text: text || undefined,
          visible: isVisible(el),
          enabled: html.disabled !== true,
          cssPath: cssPathOf(el),
        };
      });
    },
    { selector: INTERACTIVE_SELECTOR, textMax: TEXT_MAX_LENGTH },
  );
}

/**
 * Picks the first uniquely-matching candidate per element, drops noise
 * (hidden elements without strong identifiers), dedupes, validates with the
 * shared zod schema, and applies the inventory cap (visible + identified
 * elements first).
 */
async function resolveElements(page: Page, raw: RawElement[]): Promise<InventoryElement[]> {
  const kept = raw.filter((el) => el.visible || hasStrongIdentifier(el));
  kept.sort((a, b) => elementScore(b) - elementScore(a));

  const result: InventoryElement[] = [];
  const seen = new Set<string>();

  for (const el of kept) {
    if (result.length >= MAX_INVENTORY_ELEMENTS) break;

    let selector = el.cssPath;
    for (const candidate of selectorCandidates(el)) {
      try {
        if ((await page.locator(candidate).count()) === 1) {
          selector = candidate;
          break;
        }
      } catch {
        // malformed candidate (exotic attribute value) — try the next one
      }
    }
    if (seen.has(selector)) continue;
    seen.add(selector);

    const parsed = InventoryElementSchema.safeParse({
      selector,
      id: el.id,
      name: el.name,
      role: el.role ?? implicitRole(el.tag, el.typeAttr),
      placeholder: el.placeholder,
      text: el.text,
      tag: el.tag,
      visible: el.visible,
      enabled: el.enabled,
    });
    if (!parsed.success) {
      logger.warn(`dropping invalid inventory element (${selector}): ${parsed.error.message}`);
      continue;
    }
    result.push(parsed.data);
  }

  return result;
}
