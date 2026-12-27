'use strict';

// Saved templates: saving the page in the builder as a template of the site,
// the template library of the builder (its tabs, the site's saved templates,
// inserting one into the page), and the list of saved templates in the
// administration.
//
// Only the site's own templates are used. The library's "Blocks" and "Pages"
// tabs list the vendor's online catalogue, and its cloud templates need an
// account at the vendor: neither is touched.

const { When, Then } = require('@cucumber/cucumber');
const { friendly } = require('webship-js/tests/step-definitions/webship');
const {
  WAITS,
  settle,
  navigate,
  clean,
  listed,
  same,
  namePattern,
  eventually,
  requireBuilder,
  preview,
  saveOptions,
  widgetsOnPage,
  remember,
} = require('./elementor-helpers');

/** The template library's dialog. */
function library(world) {
  return world.page.locator('#elementor-template-library-modal');
}

/** Fail plainly when the library is not open. */
async function requireLibrary(world) {
  if (!(await library(world).isVisible())) {
    throw friendly({ message: 'The template library is not open.', hint: 'Open it first: When I open the template library in the builder.' });
  }
}

/** Wait for the library's own loading screen to be gone. */
async function libraryLoaded(world) {
  await library(world).locator('#elementor-template-library-loading:visible, .elementor-loader-wrapper:visible').first().waitFor({ state: 'hidden', timeout: WAITS.page }).catch(() => {});
}

/** The rows of the site's saved templates in the library. */
function templateRows(world) {
  return library(world).locator('.elementor-template-library-template-local');
}

/** The names of the saved templates the library lists. */
async function templateNames(world) {
  return templateRows(world).locator('.elementor-template-library-template-name').allInnerTexts();
}

/**
 * Wait until the library lists the site's saved templates. On its first
 * opening the library can show its empty state ("Haven't Saved Templates
 * Yet?") although the site has saved templates; its "Sync Library" button
 * loads them, as a person would press it. It is pressed once, only then.
 */
async function siteTemplatesListed(world) {
  await libraryLoaded(world);
  const listedNow = async () => (await templateRows(world).count()) > 0;
  if (await eventually(listedNow, WAITS.lookup)) return;
  await library(world).getByRole('button', { name: 'Sync Library' }).click();
  await libraryLoaded(world);
  await eventually(listedNow, WAITS.page);
}

/**
 * Save the page in the builder as a template of the site ("Save as Template"
 * in the save options, "Site Templates"), with a name. The template is deleted
 * again after the scenario. Use a name with "Suite" in it: the build script's
 * reset removes every such template after a run that stopped half way.
 *
 * Example #1: When I save the page as a template named "Suite saved page"
 * Example #2: And I save the page as a template named "Suite landing"
 * Example #3: When we save the page as a template named "Suite copy"
 * Example #4: When I save the post as a template named "Suite story"
 * Example #5: And I save the page as a template named "Suite template"
 */
When(/^(?:I |we )*save the (?:page|post) as a template named "([^"]*)"$/, async function (name) {
  await requireBuilder(this);
  const entry = await saveOptions(this, 'Save as Template');
  await entry.click();
  const field = library(this).getByPlaceholder('Give your template a name');
  await field.waitFor({ state: 'visible', timeout: WAITS.page });
  await field.fill(name);
  const site = library(this).locator('input[value="local"]');
  if (await site.count()) await site.check();
  const answer = this.page.waitForResponse((r) => r.url().includes('admin-ajax.php') && /save_template/.test(r.request().postData() || ''), { timeout: WAITS.page });
  await library(this).locator('form').getByRole('button', { name: /^Save$/ }).last().click();
  const response = await answer;
  let body = null;
  try { body = await response.json(); } catch { /* not JSON */ }
  const saved = body && body.data && body.data.responses && body.data.responses.save_template;
  if (!saved || !saved.success || !saved.data || !saved.data.template_id) {
    throw friendly({ message: `The builder could not save the template "${name}": HTTP ${response.status()}, ${JSON.stringify(saved || body).slice(0, 300)}.`, hint: 'Only the site\'s own templates are saved here; cloud templates need an account at the vendor.' });
  }
  remember(this, 'elementor_library', saved.data.template_id);
});

/**
 * Open the template library of the builder: the folder button of the
 * "Drag widget here" area at the end of the page.
 *
 * Example #1: When I open the template library in the builder
 * Example #2: And I open the template library in the builder
 * Example #3: When we open the template library in the page builder
 * Example #4: When I open the template library in the page builder
 * Example #5: Given I open the template library in the builder
 */
When(/^(?:I |we )*open the template library in the (?:page )?builder$/, async function () {
  await requireBuilder(this);
  const button = preview(this).locator('#elementor-add-new-section .elementor-add-template-button').first();
  await button.scrollIntoViewIfNeeded();
  await button.click();
  try {
    await library(this).waitFor({ state: 'visible', timeout: WAITS.page });
  } catch (err) {
    throw friendly({ message: 'The template library did not open.', cause: err, hint: 'The folder button sits in the "Drag widget here" area at the end of the page.' });
  }
  await libraryLoaded(this);
});

/**
 * Open a tab of the template library ("Blocks", "Pages", "Templates"). The
 * "Templates" tab lists the site's saved templates.
 *
 * Example #1: When I open the "Templates" tab of the template library
 * Example #2: And I open the "Templates" tab of the template library
 * Example #3: When we open the "Templates" tab of the template library
 * Example #4: When I open the "Templates" tab of the template library
 * Example #5: Given I open the "Templates" tab of the template library
 */
When(/^(?:I |we )*open the "([^"]*)" tab of the template library$/, async function (name) {
  await requireLibrary(this);
  const tab = library(this).getByRole('tab', { name: namePattern(name) });
  if (!(await tab.count())) {
    throw friendly({ message: `The template library has no "${name}" tab. It has: ${listed(await library(this).getByRole('tab').allInnerTexts())}.`, hint: 'The tabs are at the top of the library.' });
  }
  await tab.first().click();
  await eventually(async () => (await tab.first().getAttribute('aria-selected')) === 'true' || (await tab.first().evaluate((t) => t.classList.contains('elementor-active'))), WAITS.lookup);
  if (same(name, 'Templates')) await siteTemplatesListed(this);
});

/**
 * Assert the "Templates" tab of the library lists, or does not list, a saved
 * template of the site by its name.
 *
 * Example #1: Then the template library should list "Call to action"
 * Example #2: And the template library should list "Suite saved page"
 * Example #3: Then the template library should not list "Suite removed"
 * Example #4: Then the template library should list "Suite landing"
 * Example #5: And the template library should not list "Pricing table"
 */
Then(/^the template library should( not)* list "([^"]*)"$/, async function (notCase, name) {
  await requireLibrary(this);
  await siteTemplatesListed(this);
  const names = await templateNames(this);
  const has = names.some((n) => same(n, name));
  if (!notCase && !has) throw friendly({ message: `Expected the template library to list "${name}". It lists: ${listed(names)}.`, hint: 'Open its "Templates" tab first: When I open the "Templates" tab of the template library.' });
  if (notCase && has) throw friendly({ message: `Expected the template library not to list "${name}", but it does.`, hint: 'The list is the site\'s saved templates.' });
});

/**
 * Insert a saved template of the site into the page (its "Insert" button in
 * the "Templates" tab). The library closes and the page holds the template's
 * widgets; a question about the template's page settings is answered "No".
 *
 * Example #1: When I insert the template "Call to action"
 * Example #2: And I insert the template "Suite saved page"
 * Example #3: When we insert the template "Call to action"
 * Example #4: When I insert the template "Suite landing"
 * Example #5: And I insert the template "Call to action"
 */
When(/^(?:I |we )*insert the template "([^"]*)"$/, async function (name) {
  await requireLibrary(this);
  await siteTemplatesListed(this);
  const row = templateRows(this).filter({ has: this.page.locator('.elementor-template-library-template-name', { hasText: namePattern(name) }) }).first();
  if (!(await row.count())) throw friendly({ message: `The template library has no template "${name}" to insert. It lists: ${listed(await templateNames(this))}.`, hint: 'Open its "Templates" tab first: When I open the "Templates" tab of the template library.' });
  const before = await preview(this).locator('[data-widget_type]').count();
  await row.hover();
  await row.locator('.elementor-template-library-template-insert, button:has-text("Insert")').first().click();
  // A page template asks whether its page settings come along; the page keeps its own.
  const question = this.page.locator('.dialog-widget:visible').filter({ hasText: /settings/i }).first();
  if (await eventually(async () => (await question.count()) > 0 || !(await library(this).isVisible()), WAITS.lookup) && await question.count()) {
    await question.getByRole('button', { name: /^No$/i }).or(question.locator('.dialog-cancel')).first().click();
  }
  if (!(await eventually(async () => (await preview(this).locator('[data-widget_type]').count()) > before, WAITS.page))) {
    throw friendly({ message: `The template "${name}" was inserted, but the page holds no new widget. It holds: ${listed(await widgetsOnPage(this))}.`, hint: 'An empty template inserts nothing.' });
  }
  await library(this).waitFor({ state: 'hidden', timeout: WAITS.page }).catch(() => {});
});

/**
 * Close the template library.
 *
 * Example #1: When I close the template library
 * Example #2: And I close the template library
 * Example #3: When we close the template library
 * Example #4: Then I close the template library
 * Example #5: Given I close the template library
 */
When(/^(?:I |we )*close the template library$/, async function () {
  await requireLibrary(this);
  await library(this).getByRole('button', { name: 'Close' }).first().click();
  await library(this).waitFor({ state: 'hidden', timeout: WAITS.page });
});

/**
 * Assert the list of saved templates in the administration ("Saved
 * templates" admin screen) lists, or does not list, a template, of a type when
 * one is given ("Page", "Section", "Container").
 *
 * Example #1: Then the saved templates should list "Call to action"
 * Example #2: And the saved templates should list "Call to action" as a "Section"
 * Example #3: Then the saved templates should not list "Suite removed"
 * Example #4: Then the saved templates should list "Suite saved page" as a "Page"
 * Example #5: And the saved templates should not list "Pricing table"
 */
Then(/^the saved templates should( not)* list "([^"]*)"(?: as an? "([^"]*)")?$/, async function (notCase, name, type) {
  await navigate(this, '/wp-admin/edit.php?post_type=elementor_library&tabs_group=library');
  const rows = this.page.locator('#the-list tr').filter({ has: this.page.locator('.row-title') });
  const all = await rows.evaluateAll((trs) => trs.map((t) => ({
    name: (t.querySelector('.row-title') || {}).textContent || '',
    type: ((t.querySelector('td.column-elementor_library_type, td.elementor_library_type') || {}).textContent || '').trim(),
  })));
  const found = all.find((r) => same(r.name, name));
  if (notCase) {
    if (found) throw friendly({ message: `Expected the saved templates not to list "${name}", but they do.`, hint: 'A template a scenario saves is deleted after it.' });
    return;
  }
  if (!found) throw friendly({ message: `Expected the saved templates to list "${name}". They list: ${listed(all.map((r) => r.name))}.`, hint: 'The list is on the "Saved templates" admin screen.' });
  if (type && !same(found.type, type)) throw friendly({ message: `Expected "${name}" to be a "${type}" template, but it is a "${clean(found.type)}" one.`, hint: 'The type shows in the "Type" column of the list.' });
  await settle(this);
});
