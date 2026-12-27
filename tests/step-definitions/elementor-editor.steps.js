'use strict';

// The page builder: opening a page in it, the widgets panel (search, add a
// widget by dragging it into the page), selecting a widget, the panel's tabs,
// sections and controls, duplicate and delete, undo and the history, the
// responsive modes, the page settings, saving a draft, publishing, the preview
// and leaving the builder.
//
// The builder is heavy: a panel, a top bar and the page itself in a frame.
// The steps find everything by what a person reads (the widget's name in the
// panel, a control's label, a button's name in the top bar) and wait on the
// builder's own signals (its loading screen, the "editable" mark of the widget
// the panel edits, the answer of its save request), never on the clock.

const { Given, When, Then } = require('@cucumber/cucumber');
const { friendly } = require('webship-js/tests/step-definitions/webship');
const {
  WAITS,
  settle,
  navigate,
  supplied,
  restRequest,
  clean,
  listed,
  same,
  namePattern,
  eventually,
  kindSelector,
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
  saveWith,
  remember,
} = require('./elementor-helpers');

/** The id of a page or post by its title, through the REST API of the session (any status the account may see). */
async function findByTitle(world, type, title) {
  const route = type === 'page' ? 'pages' : 'posts';
  const answer = await restRequest(world, `/wp/v2/${route}?search=${encodeURIComponent(title)}&status=any&per_page=50&context=edit&_fields=id,title`);
  const list = Array.isArray(answer.json) ? answer.json : [];
  const found = list.find((p) => same((p.title && (p.title.raw || p.title.rendered)) || '', title));
  if (!found) {
    // A visitor, or an account that may not edit it, gets a 400 for context=edit: try the public list.
    const open = await restRequest(world, `/wp/v2/${route}?search=${encodeURIComponent(title)}&per_page=50&_fields=id,title`);
    const pub = (Array.isArray(open.json) ? open.json : []).find((p) => same((p.title && p.title.rendered) || '', title));
    if (pub) return pub.id;
    throw friendly({
      message: `There is no ${type} "${title}" (the REST API listed ${listed(list.map((p) => (p.title && (p.title.raw || p.title.rendered)) || ''))}).`,
      hint: 'The build of the site makes the pages "Widgets" and "Builder Playground" and the post "Author notes".',
    });
  }
  return found.id;
}

// ---------------------------------------------------------------------------
// Opening and leaving the builder
// ---------------------------------------------------------------------------

/**
 * Open a page or a post in the page builder by its title, and wait for the
 * builder to load. It goes the way a person goes: to the list of pages or
 * posts, then the row's link that opens the builder; a page that was never
 * built with the builder has no such link, so its builder address is opened.
 *
 * Example #1: When I open the page "Widgets" in the builder
 * Example #2: And I open the page "Builder Playground" in the builder
 * Example #3: When we open the post "Author notes" in the builder
 * Example #4: Given I open the page "Builder Playground" in the page builder
 * Example #5: When I open the post "Author notes" in the page builder
 */
When(/^(?:I |we )*open the (page|post) "([^"]*)" in the (?:page )?builder$/, async function (type, title) {
  const id = await findByTitle(this, type, title);
  await navigate(this, `/wp-admin/edit.php${type === 'page' ? '?post_type=page' : ''}`);
  const row = this.page.locator(`#the-list tr#post-${id}`);
  const link = row.locator('a[href*="action=elementor"]').first();
  if (await row.count() && await link.count()) {
    await row.hover();
    await Promise.all([this.page.waitForURL(/action=elementor/, { timeout: WAITS.page }), link.click()]);
  } else {
    await navigate(this, `/wp-admin/post.php?post=${id}&action=elementor`);
  }
  if (!/action=elementor/.test(this.page.url())) {
    throw friendly({
      message: `The ${type} "${title}" did not open in the builder: the site sent the browser to ${this.page.url()}.`,
      hint: 'The role manager may keep this account out of the builder, or the account may not edit this content.',
    });
  }
  await waitForBuilder(this);
});

/**
 * Make a new draft page with a title (through the REST API, as the account of
 * the session) and open it in the builder. The page is deleted again after the
 * scenario. Use a title with "Suite" in it: the build script's reset removes
 * every such page after a run that stopped half way.
 *
 * Example #1: Given I am editing a new page "Suite landing" in the builder
 * Example #2: Given we are editing a new page "Suite drafts" in the builder
 * Example #3: And I am editing a new page "Suite responsive" in the builder
 * Example #4: Given I am editing a new page "Suite templates" in the page builder
 * Example #5: Given I am editing a new post "Suite story" in the builder
 */
Given(/^(?:I am |we are )*editing a new (page|post) "([^"]*)" in the (?:page )?builder$/, async function (type, title) {
  const route = type === 'page' ? 'pages' : 'posts';
  const made = await restRequest(this, `/wp/v2/${route}`, { method: 'POST', data: { title, status: 'draft' } });
  if (made.status !== 201 || !made.json || !made.json.id) {
    throw friendly({
      message: `Could not make the ${type} "${title}": HTTP ${made.status}, ${clean(made.text).slice(0, 200)}.`,
      hint: 'Log in first, as an account that may write pages (Given I am a logged in user with the "editor" user).',
    });
  }
  remember(this, type, made.json.id);
  await navigate(this, `/wp-admin/post.php?post=${made.json.id}&action=elementor`);
  await waitForBuilder(this);
});

/**
 * Assert the page builder is (or is not) on the screen, loaded, editing the
 * page with the title when one is given (the document name in the top bar).
 *
 * Example #1: Then I should see the page builder
 * Example #2: Then I should not see the page builder
 * Example #3: Then I should see the page builder editing "Widgets"
 * Example #4: And we should see the page builder editing "Builder Playground"
 * Example #5: Then I should see the builder
 */
Then(/^(?:I |we )*should( not)* see the (?:page )?builder(?: editing "([^"]*)")?$/, async function (notCase, title) {
  const open = /[?&]action=elementor\b/.test(this.page.url()) && (await this.page.locator('#elementor-preview-iframe').count()) > 0;
  if (notCase) {
    if (open) throw friendly({ message: `Expected no page builder, but it is on the screen (${this.page.url()}).`, hint: 'The role manager keeps a role out of the builder; check it on the "Role manager" admin screen.' });
    return;
  }
  if (!open) throw friendly({ message: `Expected the page builder, but the browser is at ${this.page.url()}.`, hint: 'Open a page in it first: When I open the page "Widgets" in the builder.' });
  await waitForBuilder(this);
  if (supplied(title)) {
    const bar = topBar(this).getByRole('button', { name: new RegExp(`^\\s*${clean(title).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i') });
    if (!(await eventually(async () => (await bar.count()) > 0, WAITS.lookup))) {
      const docTitle = await this.page.evaluate(() => (window.elementor && window.elementor.documents.getCurrent().container.settings.get('post_title')) || document.title);
      throw friendly({ message: `Expected the builder to edit "${title}", but it edits "${clean(docTitle)}".`, hint: 'The name of the page shows in the middle of the top bar.' });
    }
  }
});

/**
 * Leave the builder for the administration through its menu ("Exit to
 * WordPress"), and wait for the administration screen.
 *
 * Example #1: When I exit the builder
 * Example #2: And I exit the page builder
 * Example #3: When we exit the builder
 * Example #4: Then I exit the builder
 * Example #5: When I leave the builder
 */
When(/^(?:I |we )*(?:exit|leave) the (?:page )?builder$/, async function () {
  await requireBuilder(this);
  await Promise.all([
    this.page.waitForURL((url) => !/action=elementor/.test(String(url)), { timeout: WAITS.page }),
    builderMenu(this, 'Exit to WordPress'),
  ]);
  await settle(this);
});

// ---------------------------------------------------------------------------
// The widgets panel
// ---------------------------------------------------------------------------

/** Open the panel's list of widgets (the "+" of the top bar) when the panel shows something else. */
async function openWidgetsPanel(world) {
  if ((await world.page.locator('#elementor-panel-elements-search-input:visible').count()) === 0) {
    await topBar(world).getByRole('button', { name: 'Add Element' }).click();
    await world.page.locator('#elementor-panel-elements-search-input').waitFor({ state: 'visible', timeout: WAITS.step });
  }
}

/** The panel's buttons for a widget name, that a person can use (not a locked one), plain widgets before the new kind. */
async function widgetButtons(world, name, group) {
  await openWidgetsPanel(world);
  const search = world.page.locator('#elementor-panel-elements-search-input');
  let scope = world.page.locator('#elementor-panel-elements');
  if (supplied(group)) {
    await search.fill('');
    const category = world.page.locator('.elementor-panel-category').filter({ has: world.page.locator('.elementor-panel-category-title', { hasText: new RegExp(`^\\s*${clean(group)}\\b`, 'i') }) });
    if (!(await category.count())) {
      const groups = await world.page.locator('.elementor-panel-category-title').allInnerTexts();
      throw friendly({ message: `The widgets panel has no "${group}" group. It shows: ${listed(groups.map((g) => g.split('\n')[0]))}.`, hint: 'Write the group as the panel heads it ("Basic", "General", "Layout").' });
    }
    scope = category.first();
    if (await scope.locator('.elementor-panel-category-items:visible').count() === 0) await scope.locator('.elementor-panel-category-title').click();
  } else {
    await search.fill(name);
  }
  const all = scope.locator('.elementor-element-wrapper:visible').filter({ has: world.page.locator('.title', { hasText: namePattern(name) }) });
  const usable = [];
  const plain = [];
  for (let i = 0; i < await all.count(); i += 1) {
    const wrapper = all.nth(i);
    if (await wrapper.evaluate((w) => w.classList.contains('elementor-element--promotion') || Boolean(w.querySelector('.eicon-lock')))) continue;
    const isNew = await wrapper.locator('.eicon-atomic').count();
    (isNew ? usable : plain).push(wrapper.locator('button.elementor-element, .elementor-element').first());
  }
  return [...plain, ...usable];
}

/**
 * Type in the search field of the widgets panel.
 *
 * Example #1: When I search the widgets panel for "Counter"
 * Example #2: And I search the widgets panel for "progress"
 * Example #3: When we search the widgets panel for "Icon"
 * Example #4: When I search the widgets panel for "Tabs"
 * Example #5: When I search the widgets panel for "map"
 */
When(/^(?:I |we )*search the widgets panel for "([^"]*)"$/, async function (text) {
  await requireBuilder(this);
  await openWidgetsPanel(this);
  await this.page.locator('#elementor-panel-elements-search-input').fill(text);
});

/**
 * Assert the widgets panel lists (or does not list) a widget a person can use.
 * A widget the free plugin only shows with a lock (a paid one) counts as not
 * listed. After a search, the list is the search's result.
 *
 * Example #1: Then the widgets panel should list "Counter"
 * Example #2: And the widgets panel should not list "Countdown"
 * Example #3: Then the widgets panel should list "Progress Bar"
 * Example #4: Then the widgets panel should not list "Form"
 * Example #5: And the widgets panel should list "Icon List"
 */
Then(/^the widgets panel should( not)* list "([^"]*)"$/, async function (notCase, name) {
  await requireBuilder(this);
  await openWidgetsPanel(this);
  const search = this.page.locator('#elementor-panel-elements-search-input');
  if (!clean(await search.inputValue())) await search.fill(name);
  const all = this.page.locator('#elementor-panel-elements .elementor-element-wrapper:visible');
  const titles = [];
  const usable = [];
  for (let i = 0; i < await all.count(); i += 1) {
    const wrapper = all.nth(i);
    const title = clean(await wrapper.locator('.title').innerText());
    const locked = await wrapper.evaluate((w) => w.classList.contains('elementor-element--promotion') || Boolean(w.querySelector('.eicon-lock')));
    titles.push(locked ? `${title} (locked)` : title);
    if (!locked && same(title, name)) usable.push(title);
  }
  if (!notCase && !usable.length) throw friendly({ message: `Expected the widgets panel to list "${name}". It lists: ${listed(titles)}.`, hint: 'A locked widget needs the paid plugin; the free one only advertises it.' });
  if (notCase && usable.length) throw friendly({ message: `Expected the widgets panel not to list "${name}", but it does.`, hint: 'The search field filters the list: check what it holds.' });
});

/**
 * Add a widget to the page: find it in the widgets panel (by its name, in a
 * group of the panel when one is given) and drag it into the page, onto the
 * "Drag widget here" area at its end, as a person does. The builder puts it in
 * a new container and opens its settings in the panel. Where the panel has two
 * widgets of a name (a plain one and one of the new kind), the plain one is
 * taken; name the group for the other.
 *
 * Example #1: When I add the "Heading" widget to the page
 * Example #2: And I add the "Counter" widget to the page
 * Example #3: When we add the "Text Editor" widget to the page
 * Example #4: When I add the "Heading" widget from the "Atomic Elements" group to the page
 * Example #5: And I add the "Button" widget from the "Basic" group to the page
 */
When(/^(?:I |we )*add the "([^"]*)" widget(?: from the "([^"]*)" group)? to the page$/, async function (name, group) {
  await requireBuilder(this);
  const buttons = await widgetButtons(this, name, group);
  if (!buttons.length) {
    const titles = await this.page.locator('#elementor-panel-elements .elementor-element-wrapper:visible .title').allInnerTexts();
    throw friendly({ message: `The widgets panel has no "${name}" widget to add${supplied(group) ? ` in the "${group}" group` : ''}. It shows: ${listed(titles)}.`, hint: 'A locked widget needs the paid plugin; the free one only advertises it.' });
  }
  const before = await preview(this).locator('[data-widget_type]').count();
  const target = preview(this).locator('#elementor-add-new-section .elementor-add-section-drag-title, #elementor-add-new-section .elementor-add-section-inner').first();
  await target.scrollIntoViewIfNeeded();
  await buttons[0].dragTo(target);
  const added = await eventually(async () => (await preview(this).locator('[data-widget_type]').count()) > before, WAITS.step);
  if (!added) {
    throw friendly({ message: `The "${name}" widget was dragged into the page, but the page holds no new widget. It holds: ${listed(await widgetsOnPage(this))}.`, hint: 'The drop area is the "Drag widget here" box at the end of the page; a dialog over the builder can catch the drop.' });
  }
  await this.page.locator('#elementor-panel-header-title', { hasText: /^Edit /i }).waitFor({ timeout: WAITS.step }).catch(() => {});
});

/**
 * Select a widget of the page in the builder, so the panel shows its
 * settings: the first of its kind, or the one that shows a text. It goes
 * through the widget's own "Edit <name>" handle, which the builder shows when
 * the pointer is over the widget.
 *
 * Example #1: When I select the "Heading" widget
 * Example #2: And I select the "Counter" widget
 * Example #3: When I select the "Heading" widget with "Playground heading"
 * Example #4: When we select the "Button" widget with "Playground button"
 * Example #5: And I select the "Text Editor" widget
 */
When(/^(?:I |we )*select the "([^"]*)" widget(?: with "([^"]*)")?$/, async function (name, text) {
  await requireBuilder(this);
  const widget = await oneWidget(this, name, text);
  await widget.scrollIntoViewIfNeeded();
  await widget.hover();
  const editing = () => this.page.locator('#elementor-panel-header-title', { hasText: new RegExp(`^Edit ${name}$`, 'i') });
  const handle = widget.locator('.elementor-editor-element-edit').first();
  if (await handle.isVisible().catch(() => false)) await handle.click().catch(() => {});
  // The handle shows while the pointer is over the widget; a click on the widget itself selects it too.
  if (!(await eventually(async () => (await editing().count()) > 0, WAITS.brief))) await widget.click({ position: { x: 20, y: 10 } });
  try {
    await editing().waitFor({ timeout: WAITS.step });
    await eventually(async () => widget.evaluate((w) => w.classList.contains('elementor-element-editable')), WAITS.lookup);
  } catch (err) {
    throw friendly({ message: `The "${name}" widget was clicked, but the panel shows "${await panelTitle(this)}", not its settings.`, cause: err, hint: 'Close any dialog over the builder first.' });
  }
});

/**
 * Assert the panel edits a widget (its title "Edit <name>"), or shows one of
 * its other views ("Elements", "Page Settings", "History", "Site Settings").
 *
 * Example #1: Then the panel should edit the "Heading" widget
 * Example #2: And the panel should edit the "Counter" widget
 * Example #3: Then the panel should show "Page Settings"
 * Example #4: Then the panel should show "History"
 * Example #5: And the panel should show "Elements"
 */
Then(/^the panel should (?:edit the "([^"]*)" widget|show "([^"]*)")$/, async function (widget, view) {
  await requireBuilder(this);
  const wanted = supplied(widget) ? `Edit ${widget}` : view;
  const ok = await eventually(async () => same(await panelTitle(this), wanted), WAITS.step);
  if (!ok) throw friendly({ message: `Expected the panel to show "${wanted}", but it shows "${await panelTitle(this)}".`, hint: 'The title at the top of the panel names what it shows.' });
});

/**
 * Open a tab of the panel: "Content", "Style" or "Advanced" for a widget,
 * "Actions" or "Revisions" in the history.
 *
 * Example #1: When I open the "Style" tab of the panel
 * Example #2: And I open the "Content" tab of the panel
 * Example #3: When we open the "Advanced" tab of the panel
 * Example #4: When I open the "Revisions" tab of the panel
 * Example #5: And I open the "Actions" tab of the panel
 */
When(/^(?:I |we )*open the "([^"]*)" tab of the panel$/, async function (name) {
  await requireBuilder(this);
  const tabs = panel(this).locator('.elementor-panel-navigation-tab:visible, .elementor-component-tab:visible');
  const tab = tabs.filter({ hasText: namePattern(name) }).first();
  if (!(await tab.count())) {
    throw friendly({ message: `The panel has no "${name}" tab. It has: ${listed(await tabs.allInnerTexts())}.`, hint: 'A widget\'s panel has "Content", "Style" and "Advanced"; select the widget first.' });
  }
  await tab.click();
  await eventually(async () => tab.evaluate((t) => t.classList.contains('elementor-active')), WAITS.lookup);
});

/**
 * Open a section of the panel's open tab ("Text Shadow", "Motion Effects"),
 * so its controls show. A section that is open stays open.
 *
 * Example #1: When I open the "Layout" section of the panel
 * Example #2: And I open the "Motion Effects" section of the panel
 * Example #3: When we open the "Background" section of the panel
 * Example #4: When I open the "Border" section of the panel
 * Example #5: And I open the "Responsive" section of the panel
 */
When(/^(?:I |we )*open the "([^"]*)" section of the panel$/, async function (name) {
  await requireBuilder(this);
  const sections = panel(this).locator('.elementor-control-type-section:visible');
  const section = sections.filter({ hasText: namePattern(name) }).first();
  if (!(await section.count())) {
    throw friendly({ message: `The panel's open tab has no "${name}" section. It has: ${listed(await sections.allInnerTexts())}.`, hint: 'Sections belong to a tab: open the tab first (When I open the "Advanced" tab of the panel).' });
  }
  if (!(await section.evaluate((s) => s.classList.contains('elementor-open')))) await section.locator('.elementor-panel-heading, button').first().click();
  await eventually(async () => section.evaluate((s) => s.classList.contains('elementor-open')), WAITS.lookup);
});

/**
 * Set a control of the panel by its label: a text, a text area, a number or a
 * link is typed in; a select chooses the option with that text; a set of
 * buttons (an alignment) presses the one with that name; a switch is turned
 * "on" or "off". The builder shows the change in the page at once.
 *
 * Example #1: When I set the "Title" control to "Welcome to the suite"
 * Example #2: And I set the "HTML Tag" control to "H1"
 * Example #3: When I set the "Alignment" control to "Center"
 * Example #4: When I set the "Hide Title" control to "on"
 * Example #5: And I set the "Ending Number" control to "42"
 */
When(/^(?:I |we )*set the "([^"]*)" control to "([^"]*)"$/, async function (label, value) {
  await requireBuilder(this);
  const ctrl = await control(this, label);
  const type = await controlType(ctrl);
  if (type === 'select') {
    const select = ctrl.locator('select').first();
    const options = await select.locator('option').evaluateAll((os) => os.map((o) => ({ value: o.value, text: o.textContent.trim() })));
    const option = options.find((o) => same(o.text, value)) || options.find((o) => same(o.value, value));
    if (!option) throw friendly({ message: `The "${label}" control has no option "${value}". It offers: ${listed(options.map((o) => o.text))}.`, hint: 'Write the option as the list shows it.' });
    await select.selectOption(option.value);
  } else if (type === 'choose') {
    const choice = ctrl.locator('label.elementor-choices-label').filter({ hasText: namePattern(value) }).first();
    if (!(await choice.count())) {
      const names = await ctrl.locator('label.elementor-choices-label').allInnerTexts();
      throw friendly({ message: `The "${label}" control has no "${value}" button. It has: ${listed(names)}.`, hint: 'The buttons are named by their tooltips ("Start", "Center", "End").' });
    }
    const isOn = await choice.evaluate((l) => { const i = document.getElementById(l.getAttribute('for')); return Boolean(i && i.checked); });
    if (!isOn) await choice.click();
  } else if (type === 'switcher') {
    const want = /^(on|yes|true|show)$/i.test(value);
    if (!/^(on|off|yes|no|true|false|show|hide)$/i.test(value)) throw friendly({ message: `The "${label}" control is a switch: set it to "on" or "off", not "${value}".`, hint: 'For example: When I set the "Hide Title" control to "on".' });
    const input = ctrl.locator('input[type="checkbox"]').first();
    if ((await input.isChecked()) !== want) await ctrl.locator('.elementor-switch').first().click();
    await eventually(async () => (await input.isChecked()) === want, WAITS.brief);
  } else if (type === 'wysiwyg') {
    const frame = ctrl.frameLocator('iframe').first();
    if (await ctrl.locator('iframe').count()) {
      await frame.locator('body').fill(value);
    } else {
      await ctrl.locator('textarea').first().fill(value);
    }
    await ctrl.locator('textarea, iframe').first().press('Tab').catch(() => {});
  } else {
    const field = ctrl.locator('input[type="text"], input[type="number"], input[type="url"], input:not([type]), textarea').first();
    if (!(await field.count())) throw friendly({ message: `The "${label}" control (${type || 'unknown kind'}) has no field to type in.`, hint: 'Colour pickers, sliders and media fields have no step of their own yet.' });
    await field.fill(value);
    await field.dispatchEvent('input');
  }
});

/**
 * Assert the value a control of the panel holds: the text of a field, the
 * option a select shows, the pressed button of a set, "on" or "off" for a
 * switch.
 *
 * Example #1: Then the "Title" control should be "Welcome to the suite"
 * Example #2: And the "HTML Tag" control should be "H1"
 * Example #3: Then the "Alignment" control should be "Center"
 * Example #4: Then the "Hide Title" control should be "on"
 * Example #5: And the "Ending Number" control should be "42"
 */
Then(/^the "([^"]*)" control should be "([^"]*)"$/, async function (label, value) {
  await requireBuilder(this);
  const ctrl = await control(this, label);
  const type = await controlType(ctrl);
  const read = async () => {
    if (type === 'select') return ctrl.locator('select').first().evaluate((s) => (s.options[s.selectedIndex] || {}).text || '');
    if (type === 'choose') return ctrl.locator('input:checked').first().evaluate((i) => { const l = document.querySelector(`label[for="${i.id}"]`); return l ? l.textContent : i.value; }).catch(() => '(none)');
    if (type === 'switcher') return (await ctrl.locator('input[type="checkbox"]').first().isChecked()) ? 'on' : 'off';
    if (type === 'wysiwyg') return ctrl.locator('textarea').first().inputValue().then((v) => v.replace(/<[^>]+>/g, ''));
    return ctrl.locator('input, textarea').first().inputValue();
  };
  let now = '';
  const ok = await eventually(async () => { now = await read(); return same(now, value); }, WAITS.lookup);
  if (!ok) throw friendly({ message: `Expected the "${label}" control to be "${value}", but it is "${clean(now)}".`, hint: 'The panel shows the selected widget\'s controls: select the widget first.' });
});

// ---------------------------------------------------------------------------
// The page in the builder
// ---------------------------------------------------------------------------

/**
 * Assert how many widgets of a kind the page holds, in the builder or on the
 * page a visitor sees.
 *
 * Example #1: Then the page should have 1 "Heading" widget
 * Example #2: And the page should have 2 "Counter" widgets
 * Example #3: Then the page should have 0 "Alert" widgets
 * Example #4: Then the page should have 1 "Tabs" widget
 * Example #5: And the page should have 3 "Text Editor" widgets
 */
Then(/^the page should have (\d+) "([^"]*)" widgets?$/, async function (count, name) {
  const { locator } = await widgets(this, name);
  const wanted = Number(count);
  const ok = await eventually(async () => (await locator.count()) === wanted, WAITS.step);
  if (!ok) throw friendly({ message: `Expected ${wanted} "${name}" widget(s) on the page, but it has ${await locator.count()}. It holds: ${listed(await widgetsOnPage(this))}.`, hint: 'In the builder this counts the page in its preview; outside, the page the browser shows.' });
});

/**
 * Assert a widget of the page (the first of its kind) shows, or does not show,
 * a text: in the builder's preview, or on the page a visitor sees.
 *
 * Example #1: Then the "Heading" widget should show "Welcome to the suite"
 * Example #2: And the "Button" widget should show "Playground button"
 * Example #3: Then the "Heading" widget should not show "Playground heading"
 * Example #4: Then the "Counter" widget should show "Projects finished"
 * Example #5: And the "Alert" widget should show "Planned maintenance"
 */
Then(/^the "([^"]*)" widget should( not)* show "([^"]*)"$/, async function (name, notCase, text) {
  const { locator } = await widgets(this, name);
  const wanted = new RegExp(clean(text).split(' ').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'i');
  const ok = await eventually(async () => {
    const texts = await locator.allInnerTexts();
    const has = texts.some((t) => wanted.test(clean(t)));
    return notCase ? !has : has;
  }, WAITS.step);
  if (!ok) {
    const texts = await locator.allInnerTexts();
    throw friendly({
      message: notCase ? `Expected no "${name}" widget to show "${text}", but one does.` : `Expected a "${name}" widget that shows "${text}". The "${name}" widgets show: ${listed(texts)}.`,
      hint: texts.length ? 'The builder shows a change in the page as soon as a control changes.' : `The page has no "${name}" widget. It holds: ${listed(await widgetsOnPage(this))}.`,
    });
  }
});

/**
 * Assert a CSS property of the text of a widget (the first of its kind), as
 * the browser computes it: what a style control changed.
 *
 * Example #1: Then the "Heading" widget should have "text-align" set to "center"
 * Example #2: And the "Heading" widget should have "text-transform" set to "uppercase"
 * Example #3: Then the "Button" widget should have "text-align" set to "center"
 * Example #4: Then the "Text Editor" widget should have "text-align" set to "start"
 * Example #5: And the "Heading" widget should have "font-style" set to "normal"
 */
Then(/^the "([^"]*)" widget should have "([^"]*)" set to "([^"]*)"$/, async function (name, property, value) {
  const widget = await oneWidget(this, name);
  let seen = [];
  const ok = await eventually(async () => {
    seen = await widget.evaluate((w, prop) => {
      const chain = [w];
      let node = w;
      while (node && node.firstElementChild) { node = node.firstElementChild; chain.push(node); }
      return chain.map((e) => getComputedStyle(e).getPropertyValue(prop).trim());
    }, property);
    return seen.some((v) => same(v, value));
  }, WAITS.lookup);
  if (!ok) throw friendly({ message: `Expected the "${name}" widget to have ${property} "${value}", but it has ${listed(seen)}.`, hint: 'The value is the one the browser computes ("center", "700", "rgb(255, 0, 0)").' });
});

/**
 * Duplicate or delete a widget through the menu its right click opens (the
 * first of its kind, or the one that shows a text).
 *
 * Example #1: When I duplicate the "Counter" widget
 * Example #2: And I delete the "Counter" widget
 * Example #3: When I delete the "Heading" widget with "Playground heading"
 * Example #4: When we duplicate the "Button" widget with "Playground button"
 * Example #5: And I delete the "Text Editor" widget
 */
When(/^(?:I |we )*(duplicate|delete) the "([^"]*)" widget(?: with "([^"]*)")?$/, async function (action, name, text) {
  await requireBuilder(this);
  const widget = await oneWidget(this, name, text);
  const { locator } = await widgets(this, name);
  const before = await locator.count();
  await widget.scrollIntoViewIfNeeded();
  await widget.click({ button: 'right' });
  const item = this.page.locator(`.elementor-context-menu-list__item-${action}:visible`).first();
  try {
    await item.waitFor({ state: 'visible', timeout: WAITS.lookup });
  } catch (err) {
    const items = await this.page.locator('.elementor-context-menu-list__item:visible').allInnerTexts();
    throw friendly({ message: `The menu of the "${name}" widget has no "${action}". It lists: ${listed(items.map((i) => i.split('\n')[0]))}.`, cause: err, hint: 'The menu opens with a right click on the widget in the page.' });
  }
  await item.click();
  const wanted = action === 'duplicate' ? before + 1 : before - 1;
  if (!(await eventually(async () => (await locator.count()) === wanted, WAITS.step))) {
    throw friendly({ message: `After "${action}", expected ${wanted} "${name}" widget(s), but the page has ${await locator.count()}.`, hint: 'The builder may have shown a dialog; look at the screenshot.' });
  }
});

/**
 * Undo or redo the last change in the builder, with its keyboard shortcuts.
 *
 * Example #1: When I undo the last change in the builder
 * Example #2: And I undo the last change in the builder
 * Example #3: When we undo the last change in the page builder
 * Example #4: When I redo the last change in the builder
 * Example #5: And I redo the last change in the page builder
 */
When(/^(?:I |we )*(undo|redo) the last change in the (?:page )?builder$/, async function (action) {
  await requireBuilder(this);
  // The builder's history marks each undone action "applied": an undo adds one, a redo takes one away.
  const undone = () => this.page.evaluate(() => (window.elementor.documents.getCurrent().history.getItems().models || []).filter((m) => m.get('status') === 'applied').length);
  const before = await undone();
  // The shortcut goes to the builder's window: bring it to the front (a preview tab may have taken the focus).
  await this.page.bringToFront();
  // The builder takes no undo shortcut while its history panel is open: back to the widgets first.
  if (same(await panelTitle(this), 'History')) await openWidgetsPanel(this);
  await this.page.locator('#elementor-panel-header-title').click().catch(() => {});
  await this.page.keyboard.press(action === 'undo' ? 'ControlOrMeta+z' : 'ControlOrMeta+Shift+z');
  if (!(await eventually(async () => (await undone()) !== before, WAITS.lookup))) {
    throw friendly({ message: `The builder did not ${action} anything: its history is as it was.`, hint: action === 'undo' ? 'There may be nothing left to undo.' : 'Only an undone action can be redone.' });
  }
});

/**
 * Open the history of the builder (its "History" button) and assert it lists,
 * or does not list, an action ("Heading Added", "Counter Duplicate"). Only
 * actions still applied count: an undone action is greyed out and not listed.
 *
 * Example #1: Then the builder history should list "Heading Added"
 * Example #2: And the builder history should list "Heading Title Edited"
 * Example #3: Then the builder history should not list "Counter Removed"
 * Example #4: Then the builder history should list "Counter Duplicate"
 * Example #5: And the builder history should not list "Heading Added"
 */
Then(/^the builder history should( not)* list "([^"]*)"$/, async function (notCase, action) {
  await requireBuilder(this);
  if (!same(await panelTitle(this), 'History')) await topBar(this).getByRole('button', { name: 'History' }).click();
  const items = panel(this).locator('.elementor-history-item');
  await eventually(async () => (await items.count()) > 0, WAITS.lookup);
  // The builder marks an undone action "applied" (it is applied backwards) and greys it out; the others count.
  const all = await items.evaluateAll((els) => els.map((e) => ({ text: e.innerText.replace(/\s+/g, ' ').trim(), applied: !e.classList.contains('elementor-history-item-applied') })));
  const has = all.some((i) => i.applied && same(i.text, action));
  if (!notCase && !has) throw friendly({ message: `Expected the history to list "${action}". It lists: ${listed(all.filter((i) => i.applied).map((i) => i.text))}.`, hint: 'The history names an action by the widget and what changed ("Heading Title Edited").' });
  if (notCase && has) throw friendly({ message: `Expected the history not to list "${action}", but it does.`, hint: 'An undone action stays in the list, greyed out; it does not count.' });
});

// ---------------------------------------------------------------------------
// The responsive modes
// ---------------------------------------------------------------------------

/**
 * Show the page as a screen of another size: "Desktop", "Tablet" or "Mobile"
 * (the buttons of the top bar, "Tablet Portrait (up to 1024px)"...).
 *
 * Example #1: When I switch the builder to the "Tablet" view
 * Example #2: And I switch the builder to the "Mobile" view
 * Example #3: When we switch the builder to the "Desktop" view
 * Example #4: When I switch the page builder to the "Mobile Portrait" view
 * Example #5: And I switch the builder to the "Tablet Portrait" view
 */
When(/^(?:I |we )*switch the (?:page )?builder to the "([^"]*)" view$/, async function (device) {
  await requireBuilder(this);
  const tabs = topBar(this).getByRole('tab');
  const tab = topBar(this).locator(`[role="tab"][aria-label^="${clean(device).replace(/"/g, '')}" i]`).first();
  if (!(await tab.count())) {
    const names = await tabs.evaluateAll((ts) => ts.map((t) => t.getAttribute('aria-label') || t.innerText));
    throw friendly({ message: `The builder has no "${device}" view. It offers: ${listed(names)}.`, hint: 'The views are the device buttons in the middle of the top bar.' });
  }
  await tab.click();
  await eventually(async () => (await tab.getAttribute('aria-selected')) === 'true', WAITS.lookup);
  await this.page.waitForFunction(() => !document.body.classList.contains('e-is-device-mode-transitioning'), null, { timeout: WAITS.lookup }).catch(() => {});
});

/**
 * Assert the view the builder shows ("Desktop", "Tablet", "Mobile"): its
 * button pressed in the top bar, and the preview at most as wide as that
 * screen (a tablet up to 1024 pixels, a mobile up to 767).
 *
 * Example #1: Then the builder should show the "Tablet" view
 * Example #2: And the builder should show the "Mobile" view
 * Example #3: Then the builder should show the "Desktop" view
 * Example #4: Then the page builder should show the "Mobile" view
 * Example #5: And the builder should show the "Tablet" view
 */
Then(/^the (?:page )?builder should show the "([^"]*)" view$/, async function (device) {
  await requireBuilder(this);
  const selected = topBar(this).getByRole('tab', { selected: true });
  let label = '';
  const ok = await eventually(async () => {
    label = clean(await selected.first().getAttribute('aria-label').catch(() => ''));
    return label.toLowerCase().startsWith(clean(device).toLowerCase());
  }, WAITS.lookup);
  if (!ok) throw friendly({ message: `Expected the builder to show the "${device}" view, but it shows "${label}".`, hint: 'Switch with: When I switch the builder to the "Tablet" view.' });
  const max = (label.match(/up to (\d+)px/i) || [])[1];
  if (max) {
    const width = await this.page.locator('#elementor-preview-iframe').evaluate((f) => f.getBoundingClientRect().width);
    if (width > Number(max) + 1) throw friendly({ message: `The "${device}" view is pressed, but the preview is ${Math.round(width)} pixels wide (at most ${max} expected).`, hint: 'The preview narrows to the screen size of the view.' });
  }
});

// ---------------------------------------------------------------------------
// The page settings and the site settings
// ---------------------------------------------------------------------------

/**
 * Open the page settings in the panel (the "Page Settings" button of the top
 * bar): the title, the status, "Hide Title" and the layout of the page.
 *
 * Example #1: When I open the page settings in the builder
 * Example #2: And I open the page settings in the builder
 * Example #3: When we open the page settings in the page builder
 * Example #4: When I open the page settings in the builder
 * Example #5: Given I open the page settings in the builder
 */
When(/^(?:I |we )*open the page settings in the (?:page )?builder$/, async function () {
  await requireBuilder(this);
  await topBar(this).getByRole('button', { name: 'Page Settings' }).click();
  if (!(await eventually(async () => same(await panelTitle(this), 'Page Settings'), WAITS.step))) {
    throw friendly({ message: `The page settings did not open: the panel shows "${await panelTitle(this)}".`, hint: 'The button is in the top bar, beside "History".' });
  }
});

/**
 * Open the site settings of the builder (from the menu of its logo), and one
 * of their parts when it is named ("Global Colors", "Global Fonts", "Site
 * Identity", "Layout").
 *
 * Example #1: When I open the site settings in the builder
 * Example #2: When I open the "Global Colors" site settings in the builder
 * Example #3: And I open the "Global Fonts" site settings in the builder
 * Example #4: When we open the "Layout" site settings in the page builder
 * Example #5: When I open the "Site Identity" site settings in the builder
 */
When(/^(?:I |we )*open the (?:"([^"]*)" )?site settings in the (?:page )?builder$/, async function (part) {
  await requireBuilder(this);
  if (!same(await panelTitle(this), 'Site Settings') || (await panel(this).locator('.elementor-panel-menu-item:visible').count()) === 0) {
    await builderMenu(this, 'Site Settings');
  }
  const items = panel(this).locator('.elementor-panel-menu-item');
  if (!(await eventually(async () => (await items.count()) > 0, WAITS.page))) {
    throw friendly({ message: `The site settings did not open: the panel shows "${await panelTitle(this)}".`, hint: 'They open from the menu of the logo at the left of the top bar.' });
  }
  if (supplied(part)) {
    const item = items.filter({ hasText: namePattern(part) }).first();
    if (!(await item.count())) throw friendly({ message: `The site settings have no "${part}". They list: ${listed(await items.allInnerTexts())}.`, hint: 'Write the part as the site settings list it.' });
    await item.click();
    await eventually(async () => (await panel(this).locator('.elementor-control:visible').count()) > 0, WAITS.step);
  }
});

/**
 * Assert the global colours of the site settings hold a colour by its name,
 * and with a value when one is given ("#6EC1E4"). Open the "Global Colors"
 * site settings first.
 *
 * Example #1: Then the global colors should include "Primary"
 * Example #2: And the global colors should include "Accent" with the value "#61CE70"
 * Example #3: Then the global colors should not include "Brand"
 * Example #4: Then the global colors should include "Primary" with the value "#6EC1E4"
 * Example #5: And the global colors should include "Text"
 */
Then(/^the global colors should( not)* include "([^"]*)"(?: with the value "([^"]*)")?$/, async function (notCase, name, value) {
  await requireBuilder(this);
  const rows = panel(this).locator('.elementor-repeater-fields:visible');
  await eventually(async () => (await rows.count()) > 0, WAITS.step);
  const colors = await rows.evaluateAll((rs) => rs.map((r) => {
    const name = (r.querySelector('input[type="text"]') || {}).value || '';
    const shown = (r.innerText || '').match(/#[0-9a-f]{3,8}/i);
    return { name: name.trim(), value: shown ? shown[0] : '' };
  }).filter((c) => c.name));
  const found = colors.find((c) => same(c.name, name));
  if (notCase) {
    if (found) throw friendly({ message: `Expected no global color "${name}", but it is there (${found.value}).`, hint: 'The global colors are in the "Global Colors" site settings.' });
    return;
  }
  if (!found) throw friendly({ message: `Expected a global color "${name}". The site settings list: ${listed(colors.map((c) => `${c.name} ${c.value}`))}.`, hint: 'Open them first: When I open the "Global Colors" site settings in the builder.' });
  if (supplied(value) && !same(found.value, value)) throw friendly({ message: `Expected the global color "${name}" to be ${value}, but it is ${found.value}.`, hint: 'The value is the hex code the site settings show.' });
});

// ---------------------------------------------------------------------------
// Saving, publishing, the preview
// ---------------------------------------------------------------------------

/**
 * Publish the page, or save its changes when it is published already, with
 * the main button of the top bar, and wait for the builder's save to succeed.
 *
 * Example #1: When I publish the page in the builder
 * Example #2: And I publish the page in the builder
 * Example #3: When I save the changes in the builder
 * Example #4: When we publish the post in the page builder
 * Example #5: And I save the changes in the page builder
 */
When(/^(?:I |we )*(?:publish the (?:page|post)|save the changes) in the (?:page )?builder$/, async function () {
  await requireBuilder(this);
  const button = mainButton(this);
  if (await button.isDisabled()) throw friendly({ message: `The "${clean(await button.innerText())}" button of the builder is disabled: there is nothing to save.`, hint: 'The button turns on once the page changes.' });
  await saveWith(this, () => button.click(), 'publish');
});

/**
 * Save the page as a draft ("Save Draft" in the save options), and wait for
 * the builder's save to succeed.
 *
 * Example #1: When I save the page as a draft in the builder
 * Example #2: And I save the page as a draft in the builder
 * Example #3: When we save the post as a draft in the builder
 * Example #4: When I save the page as a draft in the page builder
 * Example #5: And I save the post as a draft in the page builder
 */
When(/^(?:I |we )*save the (?:page|post) as a draft in the (?:page )?builder$/, async function () {
  await requireBuilder(this);
  const entry = await saveOptions(this, 'Save Draft');
  await saveWith(this, () => entry.click(), 'save the draft');
});

/**
 * Assert whether the page in the builder has changes it has not saved: the
 * builder's own record of a change since the last save (the one behind its
 * question when the window closes).
 *
 * Example #1: Then the builder should have unsaved changes
 * Example #2: Then the builder should not have unsaved changes
 * Example #3: And the page builder should have unsaved changes
 * Example #4: And the builder should not have unsaved changes
 * Example #5: Then the page builder should not have unsaved changes
 */
Then(/^the (?:page )?builder should( not)* have unsaved changes$/, async function (notCase) {
  await requireBuilder(this);
  const changed = () => this.page.evaluate(() => Boolean(window.elementor.saver.isEditorChanged()));
  const ok = await eventually(async () => (await changed()) === !notCase, WAITS.step);
  if (!ok) {
    throw friendly({
      message: notCase ? 'Expected nothing left to save, but the builder holds changes it has not saved.' : 'Expected changes to save, but the builder holds none.',
      hint: notCase ? 'Publish or save the draft first; a save that failed leaves the changes unsaved.' : 'A change in a control or in the page is a change to save.',
    });
  }
});

/**
 * Assert the status of the page in the builder, as its page settings show it
 * ("Published", "Draft", "Pending Review", "Private").
 *
 * Example #1: Then the page should be "Published" in the builder
 * Example #2: And the page should be "Draft" in the builder
 * Example #3: Then the post should be "Pending Review" in the builder
 * Example #4: Then the page should be "Private" in the page builder
 * Example #5: And the post should be "Published" in the builder
 */
Then(/^the (?:page|post) should be "([^"]*)" in the (?:page )?builder$/, async function (status) {
  await requireBuilder(this);
  let now = '';
  const ok = await eventually(async () => {
    now = await this.page.evaluate(() => { const s = window.elementor.documents.getCurrent().config.status; return (s && (s.label || s.value)) || ''; });
    return same(now, status);
  }, WAITS.step);
  if (!ok) throw friendly({ message: `Expected the page to be "${status}" in the builder, but it is "${now}".`, hint: 'The status changes when the page is published or saved as a draft.' });
});

/**
 * Assert the message the builder shows after an action, at the bottom of the
 * screen ("Hurray! Your Page is live.", "Your changes have been saved.").
 *
 * Example #1: Then I should see the builder message "Your Page is live"
 * Example #2: And I should see the builder message "Hurray! Your Page is live."
 * Example #3: Then we should see the builder message "Your Page is live"
 * Example #4: Then I should see the page builder message "saved"
 * Example #5: And I should see the builder message "live"
 */
Then(/^(?:I |we )*should see the (?:page )?builder message "([^"]*)"$/, async function (text) {
  await requireBuilder(this);
  const wanted = new RegExp(clean(text).split(' ').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'i');
  const messages = this.page.locator('[role="alert"], #elementor-toast, .elementor-toast');
  const ok = await eventually(async () => (await messages.allInnerTexts()).some((t) => wanted.test(clean(t))), WAITS.step);
  if (!ok) throw friendly({ message: `Expected the builder message "${text}". It shows: ${listed(await messages.allInnerTexts())}.`, hint: 'The message shows for a few seconds after the action.' });
});

/**
 * Open the preview of the changes (the eye of the top bar), which the builder
 * opens in a new tab, and assert it shows, or does not show, a text. The tab is
 * closed again; the builder stays.
 *
 * Example #1: Then the preview of the changes should show "Welcome to the suite"
 * Example #2: And the preview of the changes should not show "Playground heading"
 * Example #3: Then the preview of the changes should show "Projects finished"
 * Example #4: Then the preview of the changes should show "Draft heading"
 * Example #5: And the preview of the changes should not show "Lorem"
 */
Then(/^the preview of the changes should( not)* show "([^"]*)"$/, async function (notCase, text) {
  await requireBuilder(this);
  const [tab] = await Promise.all([
    this.page.context().waitForEvent('page', { timeout: WAITS.page }),
    topBar(this).getByRole('button', { name: 'Preview Changes' }).click(),
  ]);
  try {
    await tab.waitForLoadState('domcontentloaded', { timeout: WAITS.page });
    await tab.locator('[data-elementor-type]').first().waitFor({ state: 'attached', timeout: WAITS.page });
    const wanted = new RegExp(clean(text).split(' ').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'i');
    const body = clean(await tab.locator('body').innerText());
    if (!notCase && !wanted.test(body)) throw friendly({ message: `Expected the preview of the changes to show "${text}". It shows: "${body.slice(0, 300)}".`, hint: `The preview opened ${tab.url()}.` });
    if (notCase && wanted.test(body)) throw friendly({ message: `Expected the preview of the changes not to show "${text}", but it does.`, hint: `The preview opened ${tab.url()}.` });
  } finally {
    await tab.close().catch(() => {});
  }
});

/**
 * Leave the builder for the page as a visitor sees it ("View Page" in the save
 * options), in the same tab.
 *
 * Example #1: When I view the page from the builder
 * Example #2: And I view the page from the builder
 * Example #3: When we view the post from the builder
 * Example #4: When I view the page from the page builder
 * Example #5: And I view the post from the page builder
 */
When(/^(?:I |we )*view the (?:page|post) from the (?:page )?builder$/, async function () {
  await requireBuilder(this);
  const entry = await saveOptions(this, 'View Page');
  let url = await entry.getAttribute('href');
  if (!url) url = await this.page.evaluate(() => window.elementor.documents.getCurrent().config.urls.permalink);
  await this.page.keyboard.press('Escape');
  await navigate(this, url);
});

module.exports = { findByTitle };
