'use strict';

// The page a visitor sees: whether it was made with the builder, and the free
// widgets that do something in the browser: tabs, the accordion, the counter
// that counts up, the progress bar, the alert that can be dismissed, and the
// links of an icon list.
//
// The widgets carry their own accessible roles and states (a tab list with
// aria-selected, an accordion of <details> with aria-expanded, a progress bar
// with aria-valuenow, an alert with a "Dismiss this alert." button), so the
// steps read those, the way assistive technology does, and wait on them.

const { When, Then } = require('@cucumber/cucumber');
const { friendly } = require('webship-js/tests/step-definitions/webship');
const {
  clean,
  listed,
  same,
  namePattern,
  eventually,
  kindSelector,
  widgetsOnPage,
  WAITS, COUNTER_DEFAULT_DURATION,
} = require('./elementor-helpers');

/** The text as a whitespace-tolerant, case-insensitive pattern ("contains"). */
function contains(text) {
  return new RegExp(clean(text).split(' ').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'i');
}

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

/**
 * Assert the page on the screen is (or is not) made with the page builder: it
 * holds the builder's content area (data-elementor-type) with at least one
 * element.
 *
 * Example #1: Then the page should be made with the page builder
 * Example #2: Then the page should not be made with the page builder
 * Example #3: And the page should be made with the page builder
 * Example #4: Then the page should be made with the builder
 * Example #5: And the page should not be made with the builder
 */
Then(/^the page should( not)* be made with the (?:page )?builder$/, async function (notCase) {
  const area = this.page.locator('[data-elementor-type="wp-page"], [data-elementor-type="wp-post"]').filter({ has: this.page.locator('.elementor-element') });
  const made = (await area.count()) > 0;
  if (!notCase && !made) throw friendly({ message: `Expected the page at ${this.page.url()} to be made with the page builder, but it holds none of its content.`, hint: 'A page made with the builder holds an area marked data-elementor-type="wp-page" (or "wp-post").' });
  if (notCase && made) throw friendly({ message: `Expected the page at ${this.page.url()} not to be made with the page builder, but it is.`, hint: 'The builder marks its content area with data-elementor-type.' });
});

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------

/** The tabs of the page's tabs widgets, by their names. */
function tabsOf(world) {
  return world.page.locator(`${kindSelector('nested-tabs')} [role="tab"], .elementor-widget-tabs [role="tab"]`);
}

/** One tab by its name, or fail with the names on the page. */
async function oneTab(world, name) {
  const tab = tabsOf(world).filter({ hasText: namePattern(name) }).filter({ visible: true }).first();
  if (!(await tab.count())) {
    throw friendly({ message: `The page has no "${name}" tab. Its tabs: ${listed(await tabsOf(world).filter({ visible: true }).allInnerTexts())}.`, hint: 'A tab is named by its title in the tab list.' });
  }
  return tab;
}

/**
 * Open a tab of a tabs widget by its title, and wait for it to be selected.
 *
 * Example #1: When I open the "Features" tab of the page
 * Example #2: And I open the "Pricing" tab of the page
 * Example #3: When we open the "Overview" tab of the page
 * Example #4: When I open the "Features" tab of the page
 * Example #5: And I open the "Pricing" tab of the page
 */
When(/^(?:I |we )*open the "([^"]*)" tab of the page$/, async function (name) {
  const tab = await oneTab(this, name);
  await tab.click();
  if (!(await eventually(async () => (await tab.getAttribute('aria-selected')) === 'true', WAITS.lookup))) {
    throw friendly({ message: `The "${name}" tab was clicked but is not selected.`, hint: 'A tab shows it is open with aria-selected="true".' });
  }
});

/**
 * Assert a tab is (or is not) the open one: selected in the tab list, its
 * panel shown.
 *
 * Example #1: Then the "Features" tab should be open
 * Example #2: And the "Overview" tab should not be open
 * Example #3: Then the "Pricing" tab should be open
 * Example #4: Then the "Features" tab should not be open
 * Example #5: And the "Overview" tab should be open
 */
Then(/^the "([^"]*)" tab should( not)* be open$/, async function (name, notCase) {
  const tab = await oneTab(this, name);
  const isOpen = async () => {
    if ((await tab.getAttribute('aria-selected')) !== 'true') return false;
    const id = await tab.getAttribute('aria-controls');
    return !id || this.page.locator(`[id="${id}"]`).isVisible();
  };
  const ok = await eventually(async () => (await isOpen()) === !notCase, WAITS.lookup);
  if (!ok) {
    const open = await tabsOf(this).evaluateAll((ts) => ts.filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.textContent));
    throw friendly({ message: notCase ? `Expected the "${name}" tab not to be open, but it is.` : `Expected the "${name}" tab to be open, but the open tab is ${listed(open)}.`, hint: 'Open a tab with: When I open the "Features" tab.' });
  }
});

/**
 * Assert the open tab's panel shows a text.
 *
 * Example #1: Then the open tab should show "Drag, drop and publish."
 * Example #2: And the open tab should show "Free for every site."
 * Example #3: Then the open tab should show "Everything a small team needs."
 * Example #4: Then the open tab should not show "Free for every site."
 * Example #5: And the open tab should not show "Drag, drop and publish."
 */
Then(/^the open tab should( not)* show "([^"]*)"$/, async function (notCase, text) {
  const wanted = contains(text);
  const read = async () => {
    const ids = await tabsOf(this).evaluateAll((ts) => ts.filter((t) => t.getAttribute('aria-selected') === 'true' && t.offsetParent).map((t) => t.getAttribute('aria-controls')));
    const texts = [];
    for (const id of ids) texts.push(clean(await this.page.locator(`[id="${id}"]`).innerText().catch(() => '')));
    return texts;
  };
  let texts = [];
  const ok = await eventually(async () => { texts = await read(); return texts.some((t) => wanted.test(t)) === !notCase; }, WAITS.lookup);
  if (!ok) throw friendly({ message: notCase ? `Expected the open tab not to show "${text}", but it does.` : `Expected the open tab to show "${text}". It shows: ${listed(texts)}.`, hint: texts.length ? 'Only the panel of the selected tab counts.' : 'The page has no open tab.' });
});

// ---------------------------------------------------------------------------
// The accordion
// ---------------------------------------------------------------------------

/** The items of the page's accordions. */
function accordionItems(world) {
  return world.page.locator(`${kindSelector('nested-accordion')} details.e-n-accordion-item`);
}

/** One accordion item by its title. */
async function oneItem(world, name) {
  const item = accordionItems(world).filter({ has: world.page.locator('summary', { hasText: namePattern(name) }) }).first();
  if (!(await item.count())) {
    const titles = await accordionItems(world).locator('summary').allInnerTexts();
    throw friendly({ message: `The page has no accordion item "${name}". Its items: ${listed(titles)}.`, hint: 'An item is named by its title.' });
  }
  return item;
}

/** Whether an accordion item is open: the element open and its title saying so (aria-expanded). */
async function itemOpen(item) {
  return item.evaluate((d) => d.open && d.querySelector('summary').getAttribute('aria-expanded') === 'true');
}

/**
 * Open or close an item of an accordion by its title, and wait for its state
 * (the accordion animates it).
 *
 * Example #1: When I open the "Returns" accordion item
 * Example #2: And I close the "Returns" accordion item
 * Example #3: When we open the "Shipping" accordion item
 * Example #4: When I open the "Support" accordion item
 * Example #5: And I close the "Shipping" accordion item
 */
When(/^(?:I |we )*(open|close) the "([^"]*)" accordion item$/, async function (action, name) {
  const item = await oneItem(this, name);
  const want = action === 'open';
  if ((await itemOpen(item)) !== want) await item.locator('summary').first().click();
  if (!(await eventually(async () => (await itemOpen(item)) === want, WAITS.lookup))) {
    throw friendly({ message: `The "${name}" accordion item did not ${action}.`, hint: 'The title of an item opens and closes it; aria-expanded tells its state.' });
  }
});

/**
 * Assert an accordion item is (or is not) open, and shows a text when one is
 * given.
 *
 * Example #1: Then the "Returns" accordion item should be open
 * Example #2: And the "Shipping" accordion item should not be open
 * Example #3: Then the "Returns" accordion item should be open with "Returns are free for thirty days."
 * Example #4: Then the "Support" accordion item should not be open
 * Example #5: And the "Shipping" accordion item should be open with "Orders leave within two days."
 */
Then(/^the "([^"]*)" accordion item should( not)* be open(?: with "([^"]*)")?$/, async function (name, notCase, text) {
  const item = await oneItem(this, name);
  if (!(await eventually(async () => (await itemOpen(item)) === !notCase, WAITS.lookup))) {
    throw friendly({ message: `Expected the "${name}" accordion item ${notCase ? 'to be closed' : 'to be open'}, but it is ${notCase ? 'open' : 'closed'}.`, hint: 'Open or close it with: When I open the "Returns" accordion item.' });
  }
  if (text && !notCase) {
    const shown = clean(await item.innerText());
    if (!contains(text).test(shown)) throw friendly({ message: `The open "${name}" accordion item shows "${shown}", not "${text}".`, hint: 'The text is the content of the item under its title.' });
  }
});

// ---------------------------------------------------------------------------
// Counter, progress bar, alert
// ---------------------------------------------------------------------------

/**
 * Assert a counter, by its title, counts up to a number (with its prefix and
 * suffix, as the visitor reads it: "250+"). The counter starts counting when
 * it comes into view, so it is scrolled into view and the step waits for it
 * to reach its end.
 *
 * Example #1: Then the counter "Projects finished" should reach "250+"
 * Example #2: And the counter "Projects finished" should reach "250+"
 * Example #3: Then the counter "Happy customers" should reach "1,200"
 * Example #4: Then the counter "Projects finished" should reach "250+"
 * Example #5: And the counter "Downloads" should reach "10k"
 */
Then(/^the counter "([^"]*)" should reach "([^"]*)"$/, async function (title, value) {
  const counters = this.page.locator('.elementor-counter');
  const counter = counters.filter({ has: this.page.locator('.elementor-counter-title', { hasText: namePattern(title) }) }).first();
  if (!(await counter.count())) {
    throw friendly({ message: `The page has no counter "${title}". Its counters: ${listed(await counters.locator('.elementor-counter-title').allInnerTexts())}.`, hint: 'A counter is named by its title.' });
  }
  await counter.scrollIntoViewIfNeeded();
  const number = counter.locator('.elementor-counter-number');
  const end = await number.getAttribute('data-to-value');
  const duration = Number(await number.getAttribute('data-duration')) || COUNTER_DEFAULT_DURATION;
  const read = async () => clean((await counter.locator('.elementor-counter-number-wrapper').innerText()).replace(/\s+/g, ''));
  // Done counting: the number no longer changes and has reached its end value.
  await eventually(async () => {
    const shown = (await number.innerText()).replace(/[^\d.-]/g, '');
    return end === null || Number(shown) === Number(String(end).replace(/[^\d.-]/g, ''));
  }, duration + WAITS.step);
  const shown = await read();
  if (!same(shown, value.replace(/\s+/g, ''))) throw friendly({ message: `Expected the counter "${title}" to reach "${value}", but it shows "${shown}".`, hint: `Its end value is ${end}; the prefix and the suffix count too.` });
});

/**
 * Assert a progress bar, by its title, is at a percentage (its aria-valuenow,
 * what a screen reader announces).
 *
 * Example #1: Then the progress bar "Design" should be at 75%
 * Example #2: And the progress bar "Design" should be at 75%
 * Example #3: Then the progress bar "Development" should be at 40%
 * Example #4: Then the progress bar "Design" should be at 75 percent
 * Example #5: And the progress bar "Testing" should be at 100%
 */
Then(/^the progress bar "([^"]*)" should be at (\d+)(?:%| percent)$/, async function (title, percent) {
  const bars = this.page.getByRole('progressbar');
  const bar = this.page.getByRole('progressbar', { name: namePattern(title) }).first();
  if (!(await bar.count())) {
    const names = await bars.evaluateAll((bs) => bs.map((b) => { const l = document.getElementById(b.getAttribute('aria-labelledby')); return l ? l.textContent.trim() : '(no name)'; }));
    throw friendly({ message: `The page has no progress bar "${title}". Its progress bars: ${listed(names)}.`, hint: 'A progress bar is named by its title.' });
  }
  const now = await bar.getAttribute('aria-valuenow');
  if (Number(now) !== Number(percent)) throw friendly({ message: `Expected the progress bar "${title}" to be at ${percent}%, but it is at ${now}%.`, hint: `It announces "${await bar.getAttribute('aria-valuetext')}".` });
});

/** The alerts of the page's alert widgets, by their titles. */
function alertsOf(world) {
  return world.page.locator(`${kindSelector('alert')} [role="alert"]`);
}

/**
 * Assert the page shows (or does not show) an alert, by its title.
 *
 * Example #1: Then I should see the "Planned maintenance" alert box
 * Example #2: And I should not see the "Planned maintenance" alert box
 * Example #3: Then we should see the "Planned maintenance" alert box
 * Example #4: Then I should not see the "Sale ends today" alert box
 * Example #5: And we should not see the "Planned maintenance" alert box
 */
Then(/^(?:I |we )*should( not)* see the "([^"]*)" alert box$/, async function (notCase, title) {
  const alert = alertsOf(this).filter({ hasText: contains(title) });
  const ok = await eventually(async () => ((await alert.filter({ visible: true }).count()) > 0) === !notCase, WAITS.lookup);
  if (!ok) {
    const shown = await alertsOf(this).filter({ visible: true }).locator('.elementor-alert-title').allInnerTexts();
    throw friendly({ message: notCase ? `Expected no alert "${title}", but the page shows it.` : `Expected the alert "${title}". The page shows: ${listed(shown)}.`, hint: 'A dismissed alert stays hidden until the page loads again.' });
  }
});

/**
 * Dismiss an alert by its title, with its "Dismiss this alert." button, and
 * wait for it to go.
 *
 * Example #1: When I dismiss the "Planned maintenance" alert box
 * Example #2: And I dismiss the "Planned maintenance" alert box
 * Example #3: When we dismiss the "Planned maintenance" alert box
 * Example #4: When I dismiss the "Sale ends today" alert box
 * Example #5: And we dismiss the "Planned maintenance" alert box
 */
When(/^(?:I |we )*dismiss the "([^"]*)" alert box$/, async function (title) {
  const alert = alertsOf(this).filter({ hasText: contains(title) }).filter({ visible: true }).first();
  if (!(await alert.count())) {
    throw friendly({ message: `The page shows no alert "${title}" to dismiss. It shows: ${listed(await alertsOf(this).filter({ visible: true }).locator('.elementor-alert-title').allInnerTexts())}.`, hint: 'An alert is named by its title.' });
  }
  const button = alert.getByRole('button', { name: /dismiss/i });
  if (!(await button.count())) throw friendly({ message: `The alert "${title}" has no button to dismiss it.`, hint: 'The alert widget shows the button unless its "Dismiss Icon" is turned off.' });
  await button.click();
  await alert.waitFor({ state: 'hidden', timeout: WAITS.lookup });
});

// ---------------------------------------------------------------------------
// Links of the widgets
// ---------------------------------------------------------------------------

/**
 * Assert an item of an icon list links (or does not link) somewhere, by its
 * text: to an address when one is given.
 *
 * Example #1: Then the icon list item "Read the guide" should link to "/sample-page/"
 * Example #2: And the icon list item "Free updates" should not be a link
 * Example #3: Then the icon list item "Read the guide" should be a link
 * Example #4: Then the icon list item "Contact us" should link to "/contact/"
 * Example #5: And the icon list item "Read the guide" should be a link
 */
Then(/^the icon list item "([^"]*)" should (?:(not )?be a link|link to "([^"]*)")$/, async function (text, notCase, href) {
  const items = this.page.locator(`${kindSelector('icon-list')} .elementor-icon-list-item`);
  const item = items.filter({ hasText: namePattern(text) }).first();
  if (!(await item.count())) throw friendly({ message: `The page has no icon list item "${text}". Its items: ${listed(await items.allInnerTexts())}.`, hint: 'An item is named by its text.' });
  const link = item.locator('a[href]');
  const has = (await link.count()) > 0;
  if (notCase) {
    if (has) throw friendly({ message: `Expected the icon list item "${text}" not to be a link, but it links to ${await link.first().getAttribute('href')}.`, hint: 'An item is a link when its "Link" control holds an address.' });
    return;
  }
  if (!has) throw friendly({ message: `Expected the icon list item "${text}" to be a link, but it is plain text.`, hint: 'An item is a link when its "Link" control holds an address.' });
  if (href) {
    const actual = await link.first().getAttribute('href');
    const path = (u) => { try { return new URL(u, this.page.url()).href; } catch { return u; } };
    if (path(actual) !== path(href)) throw friendly({ message: `Expected the icon list item "${text}" to link to ${href}, but it links to ${actual}.`, hint: 'The address is the one of the item\'s "Link" control.' });
  }
});

module.exports = { contains, widgetsOnPage };
