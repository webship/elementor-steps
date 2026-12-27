'use strict';

// Who may use the builder: the link that opens it in the lists of pages and
// posts, the refusal of an account the role manager keeps out, and the role
// manager's own screen.

const { Then } = require('@cucumber/cucumber');
const { friendly } = require('webship-js/tests/step-definitions/webship');
const { navigate, listed, clean, eventually, WAITS } = require('./elementor-helpers');
const { findByTitle } = require('./elementor-editor.steps');

/**
 * Assert the list of pages or posts offers (or does not offer) the link that
 * opens a page in the builder, in the row of the page with that title. The
 * list is opened first.
 *
 * Example #1: Then the pages list should offer the builder for "Widgets"
 * Example #2: And the posts list should not offer the builder for "Contributor draft"
 * Example #3: Then the pages list should offer the builder for "Builder Playground"
 * Example #4: Then the posts list should offer the builder for "Author notes"
 * Example #5: And the pages list should not offer the builder for "Sample Page"
 */
Then(/^the (page|post)s list should( not)* offer the builder for "([^"]*)"$/, async function (type, notCase, title) {
  await navigate(this, `/wp-admin/edit.php${type === 'page' ? '?post_type=page' : ''}`);
  const rows = this.page.locator('#the-list tr').filter({ has: this.page.locator('.row-title') });
  const row = rows.filter({ has: this.page.locator('.row-title', { hasText: new RegExp(`^\\s*${clean(title).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i') }) }).first();
  if (!(await row.count())) throw friendly({ message: `The ${type}s list has no "${title}". It lists: ${listed(await rows.locator('.row-title').allInnerTexts())}.`, hint: `The list shows the ${type}s this account may see.` });
  const offered = (await row.locator('a[href*="action=elementor"]').count()) > 0;
  if (!notCase && !offered) throw friendly({ message: `Expected the row of "${title}" to offer the builder, but it does not. Its links: ${listed(await row.locator('.row-actions a').allInnerTexts())}.`, hint: 'The link shows for content made with the builder, to an account the role manager lets in.' });
  if (notCase && offered) throw friendly({ message: `Expected the row of "${title}" not to offer the builder, but it does.`, hint: 'The role manager keeps a role out of the builder ("Role manager" admin screen).' });
});

/**
 * Try to open a page or post in the builder by its address, and assert the
 * site refuses: the browser does not end in the builder.
 *
 * Example #1: Then the builder should be refused for the post "Contributor draft"
 * Example #2: And the builder should be refused for the page "Widgets"
 * Example #3: Then the page builder should be refused for the post "Contributor draft"
 * Example #4: Then the builder should be refused for the post "Author notes"
 * Example #5: And the page builder should be refused for the page "Builder Playground"
 */
Then(/^the (?:page )?builder should be refused for the (page|post) "([^"]*)"$/, async function (type, title) {
  const id = await findByTitle(this, type, title);
  await navigate(this, `/wp-admin/post.php?post=${id}&action=elementor`);
  const loaded = async () => /action=elementor/.test(this.page.url()) && (await this.page.locator('#elementor-preview-iframe').count()) > 0;
  if (await eventually(loaded, WAITS.brief)) throw friendly({ message: `Expected the builder to be refused for the ${type} "${title}", but it opened (${this.page.url()}).`, hint: 'The role manager keeps a role out ("No access to editor"); an account may also lack the right to edit the content.' });
});

/**
 * Assert the role manager keeps a role out of the builder (its "No access to
 * editor" box ticked), or lets it in. The role manager's screen is opened
 * first.
 *
 * Example #1: Then the role manager should keep "Contributor" out of the builder
 * Example #2: And the role manager should not keep "Editor" out of the builder
 * Example #3: Then the role manager should not keep "Author" out of the builder
 * Example #4: Then the role manager should keep "Contributor" out of the page builder
 * Example #5: And the role manager should not keep "Subscriber" out of the builder
 */
Then(/^the role manager should( not)* keep "([^"]*)" out of the (?:page )?builder$/, async function (notCase, role) {
  await navigate(this, '/wp-admin/admin.php?page=elementor-role-manager');
  const boxes = this.page.locator('input[name="elementor_exclude_user_roles[]"]');
  if (!(await boxes.count())) throw friendly({ message: `The role manager is not on the screen (${this.page.url()}).`, hint: 'Only an administrator opens the role manager.' });
  // A box per role, its value the role's key ("editor", "contributor"); the administrator has none.
  const keys = await boxes.evaluateAll((bs) => bs.map((b) => b.value));
  const value = clean(role).toLowerCase().replace(/\s+/g, '_');
  if (!keys.includes(value)) throw friendly({ message: `The role manager has no role "${role}". It lists: ${listed(keys)}.`, hint: 'The administrator always uses the builder; the other roles are listed.' });
  const box = this.page.locator(`input[name="elementor_exclude_user_roles[]"][value="${value}"]`);
  const out = await box.first().isChecked();
  if (!notCase && !out) throw friendly({ message: `Expected the role manager to keep "${role}" out of the builder, but "No access to editor" is not ticked for it.`, hint: 'The build of the site keeps contributors out.' });
  if (notCase && out) throw friendly({ message: `Expected the role manager to let "${role}" into the builder, but "No access to editor" is ticked for it.`, hint: 'Untick "No access to editor" for the role and save.' });
});

