'use strict';

// Shared helpers for the step files of the page builder.
//
// Not a step file: it registers no step definitions and no hooks. It holds the
// plumbing the step files share, on top of the WordPress pack's helpers (the
// page budget, navigation, the REST API): the builder's screen (its panel, its
// top bar, the preview of the page in its frame), the widgets by the names the
// panel shows, the controls of the panel by their labels, the save of the
// page, and what a scenario made (pages and saved templates), so it is
// removed again afterwards.
//
// What the steps wait on, all of it the builder's own:
//   - the loading screen (#elementor-loading) hidden and the panel's loader
//     gone, then the builder's document ready (the same signals its own
//     end-to-end tests wait on);
//   - a widget in the preview frame by the kind its markup names
//     (data-widget_type="<kind>.default"), and the frame's "editable" mark on
//     the widget the panel edits;
//   - the save: the answer of the builder's save request, and the main button
//     of the top bar, which is disabled while nothing is left to save.

const { Before } = require('@cucumber/cucumber');
const { friendly, waitBudget, readUntil } = require('webship-js/tests/step-definitions/webship');
const {
  budget,
  settle,
  siteRoot,
  joinUrl,
  navigate,
  supplied,
  restRequest,
} = require('@webship-js/wordpress-steps/tests/step-definitions/wordpress-helpers');

// The World of the scenario that runs now, for the configured lengths of the waits.
let current = null;
Before(function () {
  current = this;
});

/**
 * A short length of the pack's own (worldParameters.elementor.waits.<name> of cucumber.js, in milliseconds; the env
 * var ELEMENTOR_WAIT_<NAME> wins), else webship-js's lookup length.
 */
function packWait(name) {
  const fromEnv = Number(process.env[`ELEMENTOR_WAIT_${name.toUpperCase()}`]);
  const params = current && current.parameters && current.parameters.elementor;
  const fromConfig = Number(params && params.waits && params.waits[name]);
  return fromEnv > 0 ? fromEnv : fromConfig > 0 ? fromConfig : waitBudget(current, 'lookup');
}

// The lengths of the waits (milliseconds), each a ceiling, not a pause, and each from configuration, read for the
// scenario that runs now: `lookup`, `step` and `page` are webship-js's waitBudget lengths (WEBSHIP_WAIT_<KIND>, then
// worldParameters.timeouts.<kind>); `glance` (a dialog the builder shows only sometimes, a promotion) and `brief` (a
// second look before a step decides) are the pack's own (worldParameters.elementor.waits).
const WAITS = {
  get glance() { return packWait('glance'); },
  get brief() { return packWait('brief'); },
  get lookup() { return waitBudget(current, 'lookup'); },
  get step() { return waitBudget(current, 'step'); },
  get page() { return waitBudget(current, 'page'); },
};

// Elementor's own default length of a counter's count, when the widget names none (its data-duration).
const COUNTER_DEFAULT_DURATION = 2000;

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

/** White space collapsed, typographic dashes and quotes made plain, trimmed. */
function clean(text) {
  return String(text === null || text === undefined ? '' : text)
    .replace(/[‒-―−]/g, '-')
    .replace(/[“”„‟]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/ /g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** A list for a failure message: "a", "b" and "c", or (none). */
function listed(items) {
  const all = [...new Set((items || []).map((i) => clean(i)).filter(Boolean))].map((i) => `"${i}"`);
  if (!all.length) return '(none)';
  return all.length > 12 ? `${all.slice(0, 12).join(', ')} and ${all.length - 12} more` : all.join(', ');
}

/** The same text for a person: letter case, white space, dashes and quotes aside. */
function same(a, b) {
  return clean(a).toLowerCase() === clean(b).toLowerCase();
}

/** Escape a string for a RegExp. */
function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A whole-text, case-insensitive pattern for a name a person reads ("Publish", "Tablet"). */
function namePattern(name) {
  return new RegExp(`^\\s*${clean(name).split(' ').map(escapeRegExp).join('\\s+')}\\s*$`, 'i');
}

/**
 * Read a function until it returns a truthy value, or return the last value after `timeout` ms (the step length by
 * default; 0 reads once): webship-js's readUntil, bounded by the step's time limit. A read that throws counts as "not yet".
 */
async function eventually(fn, timeout) {
  // A length of 0 reads once (a check of the page as it is now).
  if (timeout === 0) return fn();
  return readUntil(current, fn, Boolean, timeout > 0 ? timeout : WAITS.step);
}

// ---------------------------------------------------------------------------
// The widgets, by the names a person reads
// ---------------------------------------------------------------------------

// The free widgets, by the name the panel shows, lower case, and the kind their
// markup names (data-widget_type="<kind>.default"), in the builder and on the
// page a visitor sees. In the builder, a name not listed here is looked up in
// the builder's own list of widgets, so a widget of another plugin works there
// too.
const WIDGET_KINDS = {
  'container': 'container',
  'heading': 'heading',
  'image': 'image',
  'text editor': 'text-editor',
  'video': 'video',
  'button': 'button',
  'divider': 'divider',
  'spacer': 'spacer',
  'google maps': 'google_maps',
  'icon': 'icon',
  'tabs': 'nested-tabs',
  'accordion': 'nested-accordion',
  'image box': 'image-box',
  'icon box': 'icon-box',
  'image carousel': 'image-carousel',
  'basic gallery': 'image-gallery',
  'icon list': 'icon-list',
  'counter': 'counter',
  'progress bar': 'progress',
  'testimonial': 'testimonial',
  'social icons': 'social-icons',
  'alert': 'alert',
  'soundcloud': 'audio',
  'shortcode': 'shortcode',
  'html': 'html',
  'menu anchor': 'menu-anchor',
  'sidebar': 'sidebar',
  'read more': 'read-more',
  'rating': 'rating',
  'text path': 'text-path',
};

/**
 * The kind of a widget by its name. In the builder, a name the table does not
 * hold is looked up in the builder's list of the widgets it offers.
 *
 * @param {object} world
 * @param {string} name - "Heading", "Progress Bar", ...
 * @param {boolean} [inBuilder]
 * @returns {Promise<string>}
 */
async function widgetKind(world, name, inBuilder = false) {
  const key = clean(name).toLowerCase();
  if (WIDGET_KINDS[key]) return WIDGET_KINDS[key];
  if (inBuilder) {
    const kind = await world.page.evaluate((wanted) => {
      const cache = (window.elementor && window.elementor.widgetsCache) || {};
      const found = Object.entries(cache).find(([, v]) => String(v.title || '').trim().toLowerCase() === wanted);
      return found ? found[0] : null;
    }, key);
    if (kind) return kind;
  }
  throw friendly({
    message: `"${name}" is not a widget the pack knows.`,
    hint: `Use the name the widgets panel shows: ${listed(Object.keys(WIDGET_KINDS).map((k) => k.replace(/\b\w/g, (c) => c.toUpperCase())))}. In the builder, any widget the panel lists works.`,
  });
}

/** The CSS of the widgets of a kind, in the builder's preview and on the page. */
function kindSelector(kind) {
  return kind === 'container' ? '.e-con[data-element_type="container"]' : `[data-widget_type^="${kind}."]`;
}

// ---------------------------------------------------------------------------
// The builder's screen
// ---------------------------------------------------------------------------

/** Whether the page on the screen is the builder. */
async function inBuilder(world) {
  return /[?&]action=elementor\b/.test(world.page.url()) && (await world.page.locator('#elementor-preview-iframe').count()) > 0;
}

/** Fail plainly when the builder is not on the screen. */
async function requireBuilder(world) {
  if (!(await inBuilder(world))) {
    throw friendly({
      message: `The page builder is not on the screen (${world.page.url()}).`,
      hint: 'Open a page in it first: When I open the page "Widgets" in the builder.',
    });
  }
  // A promotion the builder opened since the last step would catch this step's clicks.
  await dismissPromotion(world, 0);
}

/**
 * Wait until the builder has loaded: its loading screen hidden, the panel's
 * loader gone and its document ready, the signals its own tests wait on.
 *
 * @param {object} world
 */
async function waitForBuilder(world) {
  const { page } = world;
  try {
    await page.waitForSelector('#elementor-preview-iframe', { state: 'attached', timeout: WAITS.page });
    await page.waitForSelector('#elementor-loading', { state: 'hidden', timeout: WAITS.page });
    await page.waitForSelector('.elementor-panel-loading', { state: 'detached', timeout: WAITS.page });
    await page.waitForFunction(() => Boolean(window.elementor && window.elementor.getContainer && window.elementor.getContainer('document')), null, { timeout: WAITS.page });
    await preview(world).locator('body').waitFor({ state: 'attached', timeout: WAITS.page });
  } catch (err) {
    throw friendly({
      message: `The page builder did not finish loading at ${page.url()}.`,
      cause: err,
      hint: 'The builder shows a loading screen until its panel and the preview of the page are ready. A PHP error, a plugin conflict or a role kept out of the builder (the role manager) stops it.',
    });
  }
  await takeOver(world);
  await dismissPromotion(world);
}

/**
 * The builder can open a promotion of its own over the page on a later visit
 * (an offer of its AI assistant, a new feature): a dialog the scenario did not
 * ask for, which catches every click. The step closes it with its own close
 * button, as a person would, and says so on the console. A dialog the scenario
 * opened (the template library, a question) is not a promotion: those have
 * steps of their own.
 *
 * @param {object} world
 */
async function dismissPromotion(world, wait = WAITS.glance) {
  const dialog = world.page.locator('.MuiDialog-root [role="dialog"]:visible').first();
  if (!(await eventually(async () => (await dialog.count()) > 0, wait))) return;
  const close = dialog.getByRole('button', { name: /^close$/i }).first();
  if (!(await close.count())) return;
  const heading = clean(await dialog.locator('h1, h2, h3, h4, h5, h6').first().innerText().catch(() => '')).slice(0, 80);
  await close.click();
  await dialog.waitFor({ state: 'hidden', timeout: WAITS.page }).catch(() => {});
  console.warn(`[elementor-steps] The builder showed a promotion ("${heading}"); it was closed.`);
}

/**
 * The builder locks a page while an account edits it. A scenario that opens a
 * page another account of the suite had open a moment before meets the
 * builder's "Take Over" question ("<account> has taken over and is currently
 * editing."): the step answers "Take Over", as the person would who runs the
 * test site, and says so on the console. Use a test site only: on a site
 * where people work, this takes a page from someone.
 *
 * @param {object} world
 */
async function takeOver(world) {
  const dialog = world.page.locator('.dialog-confirm-widget:visible').filter({ hasText: /currently editing/i }).first();
  if (!(await eventually(async () => (await dialog.count()) > 0, WAITS.glance))) return;
  const text = clean(await dialog.innerText()).slice(0, 160);
  await dialog.getByRole('button', { name: /^Take Over$/i }).click();
  await dialog.waitFor({ state: 'hidden', timeout: WAITS.page }).catch(() => {});
  await world.page.waitForSelector('#elementor-loading', { state: 'hidden', timeout: WAITS.page }).catch(() => {});
  console.warn(`[elementor-steps] The builder said: "${text}" The page was taken over.`);
}

/** The preview of the page, the frame in the middle of the builder. */
function preview(world) {
  return world.page.frameLocator('#elementor-preview-iframe');
}

/** The panel on the left of the builder. */
function panel(world) {
  return world.page.locator('#elementor-panel');
}

/** The top bar of the builder. */
function topBar(world) {
  return world.page.locator('#elementor-editor-wrapper-v2');
}

/** The title of the panel ("Elements", "Edit Heading", "Page Settings", "History", ...). */
async function panelTitle(world) {
  const title = world.page.locator('#elementor-panel-header-title');
  return (await title.count()) ? clean(await title.innerText()) : '';
}

/** The main button of the top bar: "Publish", "Update", "Submit", "Save". */
function mainButton(world) {
  return topBar(world).getByRole('button', { name: /^(Publish|Update|Submit|Save|Submit for Review)$/i }).first();
}

/** Open the menu behind the logo of the top bar and choose an item ("Site Settings", "Exit to WordPress"). */
async function builderMenu(world, item) {
  const { page } = world;
  await topBar(world).locator('button').first().click();
  const entry = page.getByRole('menuitem', { name: namePattern(item) });
  try {
    await entry.first().waitFor({ state: 'visible', timeout: WAITS.lookup });
  } catch (err) {
    const items = await page.getByRole('menuitem').allInnerTexts();
    await page.keyboard.press('Escape');
    throw friendly({ message: `The builder's menu has no "${item}". It lists: ${listed(items)}.`, cause: err, hint: 'The menu opens from the logo at the left of the top bar.' });
  }
  await entry.first().click();
}

/** Open the "Save Options" menu beside the main button and choose an item ("Save Draft", "Save as Template", "View Page"). */
async function saveOptions(world, item) {
  const { page } = world;
  await topBar(world).getByRole('button', { name: 'Save Options' }).click();
  const entry = page.getByRole('menuitem', { name: namePattern(item) });
  try {
    await entry.first().waitFor({ state: 'visible', timeout: WAITS.lookup });
  } catch (err) {
    const items = await page.getByRole('menuitem').allInnerTexts();
    await page.keyboard.press('Escape');
    throw friendly({ message: `The save options have no "${item}". They list: ${listed(items)}.`, cause: err, hint: 'The save options open from the arrow beside the main button of the top bar.' });
  }
  return entry.first();
}

// ---------------------------------------------------------------------------
// The widgets in the preview
// ---------------------------------------------------------------------------

/**
 * The widgets of a kind in the preview (or, outside the builder, on the page),
 * narrowed to those that show a text when one is given.
 *
 * @param {object} world
 * @param {string} name - The widget's name in the panel.
 * @param {string} [text]
 * @returns {Promise<{locator: import('playwright').Locator, kind: string}>}
 */
async function widgets(world, name, text) {
  const builder = await inBuilder(world);
  const kind = await widgetKind(world, name, builder);
  const root = builder ? preview(world) : world.page;
  let locator = root.locator(kindSelector(kind));
  if (supplied(text) && text !== '') locator = locator.filter({ hasText: new RegExp(clean(text).split(' ').map(escapeRegExp).join('\\s+'), 'i') });
  return { locator, kind, root };
}

/** The texts of the widgets of the page, for a failure message ("Heading: Widgets"). */
async function widgetsOnPage(world) {
  const builder = await inBuilder(world);
  const root = builder ? preview(world) : world.page;
  const kinds = Object.fromEntries(Object.entries(WIDGET_KINDS).map(([k, v]) => [v, k]));
  const found = await root.locator('[data-widget_type]').evaluateAll((els) => els.map((e) => [String(e.getAttribute('data-widget_type')).split('.')[0], (e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40)]));
  return found.map(([kind, text]) => `${(kinds[kind] || kind).replace(/\b\w/g, (c) => c.toUpperCase())}${text ? `: ${text}` : ''}`);
}

/**
 * One widget, the first of its kind (that shows the text, when given), or fail
 * plainly with what the page holds.
 */
async function oneWidget(world, name, text) {
  const { locator } = await widgets(world, name, text);
  try {
    await locator.first().waitFor({ state: 'attached', timeout: WAITS.step });
  } catch (err) {
    throw friendly({
      message: `Expected a "${name}" widget${supplied(text) ? ` that shows "${text}"` : ''} on the page. It holds: ${listed(await widgetsOnPage(world))}.`,
      cause: err,
      hint: 'A widget is named as the widgets panel names it ("Heading", "Text Editor", "Progress Bar").',
    });
  }
  return locator.first();
}

// ---------------------------------------------------------------------------
// The panel's controls, by their labels
// ---------------------------------------------------------------------------

/**
 * The control of the panel with a label ("Title", "Alignment", "Hide Title"),
 * among the controls on the screen. The panel shows the controls of the open
 * tab (Content, Style, Advanced) and of its open sections.
 *
 * @param {object} world
 * @param {string} label
 * @returns {Promise<import('playwright').Locator>}
 */
async function control(world, label) {
  const controls = panel(world).locator('.elementor-control:visible').filter({
    has: world.page.locator('.elementor-control-title, label.elementor-control-title', { hasText: namePattern(label) }),
  });
  if (await eventually(async () => (await controls.count()) > 0, WAITS.lookup)) return controls.first();
  const labels = await panel(world).locator('.elementor-control:visible .elementor-control-title').allInnerTexts();
  throw friendly({
    message: `The panel shows no "${label}" control. It shows: ${listed(labels)}.`,
    hint: 'The panel shows the controls of the open tab and its open sections: open the tab first (When I open the "Style" tab of the panel), or the section (When I open the "Text Shadow" section of the panel).',
  });
}

/** The kind of a control, from its class ("text", "textarea", "select", "switcher", "choose", "number", "wysiwyg", "url", ...). */
async function controlType(ctrl) {
  return ctrl.evaluate((c) => {
    const m = [...c.classList].find((x) => x.startsWith('elementor-control-type-'));
    return m ? m.replace('elementor-control-type-', '') : '';
  });
}

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------

/** Whether a response is the answer to the builder's save request. */
function isSaveResponse(response) {
  const data = response.request().postData() || '';
  return response.url().includes('admin-ajax.php') && /save_builder/.test(data);
}

/**
 * Click something that saves the page (the main button, "Save Draft") and wait
 * for the builder's save request to be answered with success.
 *
 * @param {object} world
 * @param {() => Promise<void>} action
 * @param {string} what - For the failure message ("publish", "save the draft").
 */
async function saveWith(world, action, what) {
  const { page } = world;
  const answer = page.waitForResponse(isSaveResponse, { timeout: WAITS.page });
  await action();
  let response;
  try {
    response = await answer;
  } catch (err) {
    throw friendly({ message: `The builder sent no save request after "${what}".`, cause: err, hint: 'The main button is disabled while nothing is left to save; change something first.' });
  }
  let body = null;
  try { body = await response.json(); } catch { /* not JSON */ }
  const saved = body && body.success && body.data && body.data.responses && body.data.responses.save_builder;
  if (!saved || !saved.success) {
    throw friendly({ message: `The builder could not ${what}: HTTP ${response.status()}, ${JSON.stringify(saved || body).slice(0, 300)}.`, hint: 'The account may not be allowed to publish (an author publishes posts, a contributor only submits them), or the session ended.' });
  }
  await eventually(async () => !(await page.evaluate(() => window.elementor && window.elementor.saver && window.elementor.saver.isSaving)), WAITS.step);
  return saved.data;
}

// ---------------------------------------------------------------------------
// What a scenario made
// ---------------------------------------------------------------------------

/** Remember a page, post or saved template the scenario made, to remove it afterwards. */
function remember(world, type, id) {
  world.builderMade = world.builderMade || [];
  world.builderMade.push({ type, id });
}

/** The REST route of a post type the scenario made. */
const REST_BASE = { page: 'pages', post: 'posts', elementor_library: 'elementor_library' };

/** Remove what the scenario made, through the REST API, as the session that made it. */
async function removeMade(world) {
  const made = (world.builderMade || []).splice(0);
  const failed = [];
  for (const { type, id } of made.reverse()) {
    const answer = await restRequest(world, `/wp/v2/${REST_BASE[type] || type}/${id}?force=true`, { method: 'DELETE' });
    if (answer.status !== 200 && answer.status !== 404 && answer.status !== 410) failed.push(`${type} ${id} (HTTP ${answer.status})`);
  }
  return failed;
}

module.exports = {
  get WAIT() { return WAITS.page; },
  WAITS,
  COUNTER_DEFAULT_DURATION,
  WIDGET_KINDS,
  budget,
  settle,
  siteRoot,
  joinUrl,
  navigate,
  supplied,
  restRequest,
  clean,
  listed,
  same,
  escapeRegExp,
  namePattern,
  eventually,
  widgetKind,
  kindSelector,
  inBuilder,
  requireBuilder,
  waitForBuilder,
  preview,
  panel,
  topBar,
  panelTitle,
  mainButton,
  builderMenu,
  saveOptions,
  widgets,
  widgetsOnPage,
  oneWidget,
  control,
  controlType,
  isSaveResponse,
  saveWith,
  remember,
  removeMade,
};
