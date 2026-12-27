<p align="center"><img src="https://raw.githubusercontent.com/webship/elementor-steps/2.0.x/assets/logo.svg" alt="Elementor logo" width="96"></p>

# elementor-steps

[![Test](https://github.com/webship/elementor-steps/actions/workflows/test.yml/badge.svg)](https://github.com/webship/elementor-steps/actions/workflows/test.yml)

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/elementor-steps) · [GitHub](https://github.com/webship/elementor-steps) · [Issues](https://github.com/webship/elementor-steps/issues) · [Releases](https://github.com/webship/elementor-steps/releases) · [Docs](https://webship.co/docs/webship-js/2.0.x/elementor-step-definitions) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

Cucumber step definitions for testing WordPress sites built with the free
Elementor page builder, with [webship-js](https://webship.co/docs/webship-js/2.0.x),
a BDD browser automation harness built on Playwright and Cucumber-js.

`@webship-js/elementor-steps` is an extension of
[`@webship-js/wordpress-steps`](https://github.com/webship/wordpress-steps): it
depends on it and loads it, so a project installs this one pack and has both.
The WordPress pack gives the login by a handle of the users registry, the
administration screens and menus, the block editor and the rest of the site;
this pack adds the page builder:

- **the builder itself**: opening a page or a post in it (and a new draft page
  the scenario removes again), leaving it, the page it edits;
- **the widgets panel**: its search, the widgets it offers (and the paid ones it
  only shows with a lock), adding a widget by dragging it into the page;
- **a widget**: selecting it, the panel's Content, Style and Advanced tabs, its
  sections and its controls by their labels (text, select, a set of buttons, a
  switch), what it shows in the page and its computed style, duplicating and
  deleting it;
- **the history**: undo and redo, the actions it lists;
- **the responsive views**: Desktop, Tablet and Mobile;
- **the page settings and the site settings**: "Hide Title", the global colours;
- **saving**: publishing, saving a draft, the unsaved changes, the status of the
  page, the builder's message, the preview of the changes, viewing the page;
- **saved templates**: saving a page as a template of the site, the template
  library and its "Templates" tab, inserting a template, the list of saved
  templates in the administration;
- **access**: the link that opens the builder in the lists of pages and posts,
  the refusal of a role the role manager keeps out, the role manager's settings;
- **the page a visitor sees**: whether it was made with the builder, and the
  free widgets that do something in the browser: tabs, the accordion, the counter,
  the progress bar, the alert, the links of an icon list.

No step phrase names the platform: a scenario reads `When I add the "Heading" widget
to the page` and `Then the counter "Projects finished" should reach "250+"`.

Only the free plugin: no Pro widget, no licence key, no account at the vendor,
no cloud templates.

CI builds a real site with [DDEV](https://ddev.com) on the runner (the latest
WordPress, the latest free page builder plugin from the plugin directory, its
free companion theme, the pack's test content), and runs the whole suite against
it twice on Node.js 24 and 26 on every push and pull request, checking after each
run that the site holds what it held before, then the assertions that must fail;
see [`.github/workflows/test.yml`](.github/workflows/test.yml).

## From nothing to a green run

What the machine needs: Docker, [DDEV](https://ddev.com), git, python3, and Node.js 24 or later with npm. PHP, WP-CLI and the database run in DDEV's containers.

**1. The site.** The pack's own build script (the one CI runs) makes the site in a DDEV project of type `wordpress`: the latest WordPress, the free page builder plugin from the plugin directory (its first-run screens put away, tracking off, its role manager keeping contributors out), its free companion theme "Hello Elementor", the pack's test content (the "Widgets" and "Builder Playground" pages, the saved section "Call to action", the post "Author notes" by the author and the draft "Contributor draft" by the contributor, from [`site/content/`](site/content/)), and the four accounts of [Test users](#test-users). It takes about two minutes.

```bash
git clone https://github.com/webship/elementor-steps.git
SITE_DIR="$PWD/elementor-site" elementor-steps/.github/scripts/build-ddev-site.sh
```

The site answers at `https://elementorsteps.ddev.site`. Its accounts are `administrator`, `editor`, `author` and `contributor`, each with the password `dD.123123ddd` (step 3 names them).

In the [Webship Workspace](https://github.com/webship/workspace) (container-based, DDEV by default), its Elementor plugin builds the same site instead, on top of its WordPress plugin, in a sites folder of the workspace (`dev/` here, the one `--with-needs` adds to a new workspace; `test/`, `sandboxes/` and `demos/` work the same):

```bash
bash core/scripts/plugins.sh --require elementor --with-needs
bash core/scripts/plugins.sh --activate elementor --with-needs
bash core/scripts/plugins.sh --install elementor
bash dev/cmd-elementor-project.sh elementorsite --install --add-users --sample-content
```

That site answers at `https://elementorsite.ddev.site`. `--sample-content` imports the same test content the features name. Its accounts are the plugin's, the same four with the workspace's shared password `dD.123123ddd`: `administrator`, `editor`, `author` and `contributor` (step 3 names them). The workspace's own account is the installer's.

**2. A test project.**

```bash
mkdir elementor-tests && cd elementor-tests
npm init -y
npm install --save-dev webship-js @webship-js/elementor-steps
npx init-webship-js
```

`npx init-webship-js` writes `cucumber.js`, `playwright.config.ts`, the `tests/` folders with a first feature and the `npm test` scripts, and installs Chromium. npm usually runs it already when it installs webship-js; a second run changes nothing. npm installs `@webship-js/wordpress-steps` along with the pack.

**3. `cucumber.js`.** Replace the file with the wiring of the pack: the step files of webship-js and of the pack (which loads the WordPress pack's itself), the tags that keep the assertions that must fail out of a normal run, the console noise that is not the site's fault, the address of the site, and the accounts (the JSON of [Test users](#test-users)).

```javascript
module.exports = {
  default: {
    requireModule: ['tsx/cjs'],
    require: [
      'node_modules/webship-js/tests/step-definitions/**/*.js',
      'node_modules/@webship-js/elementor-steps/tests/step-definitions/**/*.js',
      'tests/step-definitions/**/*.js',
    ],
    paths: ['tests/features/**/*.feature'],
    // Work in progress and the assertions that must fail stay out of a normal run.
    tags: 'not @wip and not @must-fail',
    format: ['@cucumber/pretty-formatter', 'json:tests/reports/cucumber_report.json'],
    worldParameters: {
      launchUrl: process.env.LAUNCH_URL || 'https://elementorsteps.ddev.site',
      // The waits webship-js adds around each page, scenario and step (milliseconds).
      minWaitTime: { page: 3000, before_scenario: 0, after_scenario: 0, before_step: 0, after_step: 0 },
      // The wait lengths of webship-js's waitBudget(), in milliseconds: lookup, step and page (WEBSHIP_WAIT_<KIND> wins).
      timeouts: { lookup: 5000, step: 10000, page: 30000 },
      // The pack's own short lengths (milliseconds): glance, a dialog the builder shows only sometimes (a promotion,
      // the "Take Over" question); brief, a second look before a step decides. ELEMENTOR_WAIT_<NAME> wins.
      elementor: { waits: { glance: 1500, brief: 3000 } },
      // Not faults of the site: Chromium's "Permissions policy violation: unload is not allowed" on the classic
      // administration screens, the template library's "Not connected" (the cloud templates need an account at the
      // vendor), and the 403 of a route of the builder only an administrator may read (global-classes/usage).
      javascript: { mode: 'warn', levels: ['error'], ignore: 'Permissions policy violation: unload is not allowed|Not connected|global-classes/usage' },
      // "admin" is the handle the WordPress pack's features give the administrator.
      users: {
        admin: { username: 'administrator', password: 'dD.123123ddd', email: 'administrator@example.com' },
        editor: { username: 'editor', password: 'dD.123123ddd', email: 'editor@example.com' },
        author: { username: 'author', password: 'dD.123123ddd', email: 'author@example.com' },
        contributor: { username: 'contributor', password: 'dD.123123ddd', email: 'contributor@example.com' },
      },
    },
  },
};
```

On a site from the Webship Workspace (step 1) the accounts are the same; its address goes in `LAUNCH_URL` (step 5).

**4. A first feature**, `tests/features/first-run.feature`:

```gherkin
Feature: First run
  Scenario: A visitor opens a tab of the page
    Given I am an anonymous user
    And I go to "/widgets/"
    Then the page should be made with the page builder
    When I open the "Features" tab of the page
    Then the open tab should show "Drag, drop and publish."

  Scenario: The editor opens a page in the builder
    Given I am a logged in user with the "editor" user
    When I open the page "Builder Playground" in the builder
    Then I should see the page builder editing "Builder Playground"
    And the "Heading" widget should show "Playground heading"
```

**5. Run it.** Set `LAUNCH_URL` to the address of the site: `https://elementorsteps.ddev.site` for the build script's site, `https://elementorsite.ddev.site` for the Workspace's.

```bash
LAUNCH_URL=https://elementorsteps.ddev.site npm test
```

A green first run prints every step, then the summary (the starter feature of `npx init-webship-js` and the two scenarios above, passed) and the HTML report it wrote:

```
3 scenarios (3 passed)
11 steps (11 passed)
[webship-js] HTML report → …/elementor-tests/tests/reports/cucumber_report.html
```

From there, copy the features of [`tests/features/`](tests/features/) (they also ship in the package, under `node_modules/@webship-js/elementor-steps/tests/features/`): together they use every step of the pack. They read no file of their own, and they run as they are on the site of either way of step 1.

### What the suite tests

The features of this repository run every step of the pack against the test site, twice in a row in CI on every change, then the assertions that must fail: a page opened in the builder with its widgets, the control values of a selected widget; a new page where a heading is added, changed, previewed, undone and redone; the widgets panel's search with a free widget listed and a paid one not; the Tablet and Mobile views; leaving the builder; a new page built from a heading and a counter, styled (an alignment checked in the computed style), published, viewed and counted up to its number; widgets duplicated and deleted and the page saved as a draft; the page settings' "Hide Title"; a saved section inserted from the template library; a page saved as a template and listed in the library and the administration; the global colours of the site settings; the tabs, the accordion, the counter, the progress bar, the alert and the icon list of the "Widgets" page as a visitor; a page written without the builder; the role manager, an editor and an author let into the builder, a contributor kept out; the builder's screens in the administration.

Every page and template a scenario makes is deleted again after it: the suite leaves the site as it found it (CI compares the accounts, the pages, posts and templates and a hash of the builder's data of each, before and after each run).

Not tested: the Pro plugin and its widgets, the cloud templates and the vendor's online library (the "Blocks" and "Pages" tabs need its servers), the theme builder (Pro), the new kind of widgets beyond adding one by its group, colour pickers, sliders and media controls (no step for them yet), and a theme other than the companion theme.

## Requirements

- Node.js 24 or later
- A webship-js 2.0 test project (webship-js 2.0.21 or later)
- A WordPress site with the free page builder plugin, and accounts on it for the suite

## Install

```bash
npm install --save-dev webship-js @webship-js/elementor-steps
```

npm installs `@webship-js/wordpress-steps` with it. List only this pack's step files in `cucumber.js`: it loads the WordPress pack's itself. A project that also lists the WordPress pack's glob is fine while npm installed one copy of it (Node loads a file once); a second, nested copy (the project pins another release line of the WordPress pack) would register every WordPress step twice, so drop that glob then.

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the [`@webship.co/workspace-elementor`](https://github.com/webship/workspace-elementor) plugin builds a site and wires this pack into its tests: see [its Install section](https://github.com/webship/workspace-elementor#install).

## How the steps find things and wait

The builder is heavy: a panel on the left, a top bar and the page itself in a frame. The steps find everything the way a person does, and wait on the builder's own signals, never on the clock:

- **How long:** every wait is a ceiling from configuration: webship-js's lengths (`worldParameters.timeouts`: lookup, step, page) and the pack's own short ones (`worldParameters.elementor.waits`: `glance` for a dialog the builder shows only sometimes, `brief` for a second look); `WEBSHIP_WAIT_<KIND>` and `ELEMENTOR_WAIT_<NAME>` win. The pack needs webship-js 2.0.23 or later.
- **Loaded:** the builder's loading screen hidden, its panel's loader gone, and its document ready (the same signals its own end-to-end tests wait on).
- **A widget** is named as the widgets panel names it ("Heading", "Text Editor", "Progress Bar"); in the page it is the element whose `data-widget_type` names that kind, in the builder's frame and on the page a visitor sees. Two widgets of a name (a plain one and one of the new kind) take the plain one unless the step names the group.
- **Adding** drags the panel's widget onto the "Drag widget here" area at the end of the page and waits for the page to hold one more widget.
- **Selecting** uses the widget's own "Edit <name>" handle, and waits for the panel's title "Edit <name>" and the widget's "editable" mark.
- **A control** is found by its label in the panel's open tab; its kind (text, select, a set of buttons, a switch) says how it is set.
- **Saving** waits for the answer of the builder's save request, and fails with what it said.
- **The page is locked while an account edits it.** A scenario that opens a page another account had open a moment before meets the builder's "Take Over" question; the step answers it and says so on the console. Use a test site.
- **The template library** can show no site templates on its first opening; the step presses its "Sync Library" once, as a person would.
- **On the page a visitor sees** the widgets carry their own roles and states (a tab list with `aria-selected`, an accordion of `<details>` with `aria-expanded`, a progress bar with `aria-valuenow`, an alert with its "Dismiss this alert." button); the steps read those. The counter counts when it is seen: the step scrolls it into view and waits for its end value.

## Test users

The accounts are configuration: the build script (or the Workspace plugin) makes them and `cucumber.js` names them; a feature never creates or deletes one.

| Handle | Account | Role | What it is for |
| --- | --- | --- | --- |
| `admin` | `administrator` | Administrator | the site settings, the role manager, saved templates |
| `editor` | `editor` | Editor | builds every page with the builder |
| `author` | `author` | Author | builds their own posts with the builder |
| `contributor` | `contributor` | Contributor | kept out of the builder by its role manager |

```json
{
  "admin": { "username": "administrator", "password": "dD.123123ddd", "email": "administrator@example.com" },
  "editor": { "username": "editor", "password": "dD.123123ddd", "email": "editor@example.com" },
  "author": { "username": "author", "password": "dD.123123ddd", "email": "author@example.com" },
  "contributor": { "username": "contributor", "password": "dD.123123ddd", "email": "contributor@example.com" }
}
```

## Steps

### `elementor-access.steps.js` (3)

- `the pages list should offer the builder for "Widgets"`: Assert the list of pages or posts offers (or does not offer) the link that opens a page in the builder, in the row of the page with that title.
- `the builder should be refused for the post "Contributor draft"`: Try to open a page or post in the builder by its address, and assert the site refuses: the browser does not end in the builder.
- `the role manager should keep "Contributor" out of the builder`: Assert the role manager keeps a role out of the builder (its "No access to editor" box ticked), or lets it in.

### `elementor-editor.steps.js` (31)

- `I open the page "Widgets" in the builder`: Open a page or a post in the page builder by its title, and wait for the builder to load.
- `I am editing a new page "Suite landing" in the builder`: Make a new draft page with a title (through the REST API, as the account of the session) and open it in the builder.
- `I should see the page builder`: Assert the page builder is (or is not) on the screen, loaded, editing the page with the title when one is given (the document name in the top bar).
- `I exit the builder`: Leave the builder for the administration through its menu ("Exit to WordPress"), and wait for the administration screen.
- `I search the widgets panel for "Counter"`: Type in the search field of the widgets panel.
- `the widgets panel should list "Counter"`: Assert the widgets panel lists (or does not list) a widget a person can use.
- `I add the "Heading" widget to the page`: Add a widget to the page: find it in the widgets panel (by its name, in a group of the panel when one is given) and drag it into the page, onto the "Drag widget here" area at its end, as a person does.
- `I select the "Heading" widget`: Select a widget of the page in the builder, so the panel shows its settings: the first of its kind, or the one that shows a text.
- `the panel should edit the "Heading" widget`: Assert the panel edits a widget (its title "Edit <name>"), or shows one of its other views ("Elements", "Page Settings", "History", "Site Settings").
- `I open the "Style" tab of the panel`: Open a tab of the panel: "Content", "Style" or "Advanced" for a widget, "Actions" or "Revisions" in the history.
- `I open the "Layout" section of the panel`: Open a section of the panel's open tab ("Text Shadow", "Motion Effects"), so its controls show.
- `I set the "Title" control to "Welcome to the suite"`: Set a control of the panel by its label: a text, a text area, a number or a link is typed in; a select chooses the option with that text; a set of buttons (an alignment) presses the one with that name; a switch is turned "on" or "off".
- `the "Title" control should be "Welcome to the suite"`: Assert the value a control of the panel holds: the text of a field, the option a select shows, the pressed button of a set, "on" or "off" for a switch.
- `the page should have 1 "Heading" widget`: Assert how many widgets of a kind the page holds, in the builder or on the page a visitor sees.
- `the "Heading" widget should show "Welcome to the suite"`: Assert a widget of the page (the first of its kind) shows, or does not show, a text: in the builder's preview, or on the page a visitor sees.
- `the "Heading" widget should have "text-align" set to "center"`: Assert a CSS property of the text of a widget (the first of its kind), as the browser computes it: what a style control changed.
- `I duplicate the "Counter" widget`: Duplicate or delete a widget through the menu its right click opens (the first of its kind, or the one that shows a text).
- `I undo the last change in the builder`: Undo or redo the last change in the builder, with its keyboard shortcuts.
- `the builder history should list "Heading Added"`: Open the history of the builder (its "History" button) and assert it lists, or does not list, an action ("Heading Added", "Counter Duplicate").
- `I switch the builder to the "Tablet" view`: Show the page as a screen of another size: "Desktop", "Tablet" or "Mobile" (the buttons of the top bar, "Tablet Portrait (up to 1024px)"...).
- `the builder should show the "Tablet" view`: Assert the view the builder shows ("Desktop", "Tablet", "Mobile"): its button pressed in the top bar, and the preview at most as wide as that screen (a tablet up to 1024 pixels, a mobile up to 767).
- `I open the page settings in the builder`: Open the page settings in the panel (the "Page Settings" button of the top bar): the title, the status, "Hide Title" and the layout of the page.
- `I open the site settings in the builder`: Open the site settings of the builder (from the menu of its logo), and one of their parts when it is named ("Global Colors", "Global Fonts", "Site Identity", "Layout").
- `the global colors should include "Primary"`: Assert the global colours of the site settings hold a colour by its name, and with a value when one is given ("#6EC1E4").
- `I publish the page in the builder`: Publish the page, or save its changes when it is published already, with the main button of the top bar, and wait for the builder's save to succeed.
- `I save the page as a draft in the builder`: Save the page as a draft ("Save Draft" in the save options), and wait for the builder's save to succeed.
- `the builder should have unsaved changes`: Assert whether the page in the builder has changes it has not saved: the builder's own record of a change since the last save (the one behind its question when the window closes).
- `the page should be "Published" in the builder`: Assert the status of the page in the builder, as its page settings show it ("Published", "Draft", "Pending Review", "Private").
- `I should see the builder message "Your Page is live"`: Assert the message the builder shows after an action, at the bottom of the screen ("Hurray! Your Page is live.", "Your changes have been saved.").
- `the preview of the changes should show "Welcome to the suite"`: Open the preview of the changes (the eye of the top bar), which the builder opens in a new tab, and assert it shows, or does not show, a text.
- `I view the page from the builder`: Leave the builder for the page as a visitor sees it ("View Page" in the save options), in the same tab.

### `elementor-frontend.steps.js` (11)

- `the page should be made with the page builder`: Assert the page on the screen is (or is not) made with the page builder: it holds the builder's content area (data-elementor-type) with at least one element.
- `I open the "Features" tab of the page`: Open a tab of a tabs widget by its title, and wait for it to be selected.
- `the "Features" tab should be open`: Assert a tab is (or is not) the open one: selected in the tab list, its panel shown.
- `the open tab should show "Drag, drop and publish."`: Assert the open tab's panel shows a text.
- `I open the "Returns" accordion item`: Open or close an item of an accordion by its title, and wait for its state (the accordion animates it).
- `the "Returns" accordion item should be open`: Assert an accordion item is (or is not) open, and shows a text when one is given.
- `the counter "Projects finished" should reach "250+"`: Assert a counter, by its title, counts up to a number (with its prefix and suffix, as the visitor reads it: "250+").
- `the progress bar "Design" should be at 75%`: Assert a progress bar, by its title, is at a percentage (its aria-valuenow, what a screen reader announces).
- `I should see the "Planned maintenance" alert box`: Assert the page shows (or does not show) an alert, by its title.
- `I dismiss the "Planned maintenance" alert box`: Dismiss an alert by its title, with its "Dismiss this alert." button, and wait for it to go.
- `the icon list item "Read the guide" should link to "/sample-page/"`: Assert an item of an icon list links (or does not link) somewhere, by its text: to an address when one is given.

### `elementor-templates.steps.js` (7)

- `I save the page as a template named "Suite saved page"`: Wait until the library lists the site's saved templates.
- `I open the template library in the builder`: Open the template library of the builder: the folder button of the "Drag widget here" area at the end of the page.
- `I open the "Templates" tab of the template library`: Open a tab of the template library ("Blocks", "Pages", "Templates").
- `the template library should list "Call to action"`: Assert the "Templates" tab of the library lists, or does not list, a saved template of the site by its name.
- `I insert the template "Call to action"`: Insert a saved template of the site into the page (its "Insert" button in the "Templates" tab).
- `I close the template library`: Close the template library.
- `the saved templates should list "Call to action"`: Assert the list of saved templates in the administration ("Saved templates" admin screen) lists, or does not list, a template, of a type when one is given ("Page", "Section", "Container").
### Phrases shared with other packs

The login, the administration screens and notices come from the WordPress pack, which this pack loads. Loaded beside the packs a site of the builder often has too (the WooCommerce, bbPress, BuddyPress and LearnPress packs, the UIkit and Bootstrap component packs, the Diffy pack), no step of this pack is ambiguous: the tabs and the alerts of the page are `the "…" tab of the page` and `the "…" alert box`, so they never take a component pack's `the "…" tab` or `the alert "…"`.

## Testing this package

```bash
npm install
SITE_DIR="$PWD/../elementor-site" .github/scripts/build-ddev-site.sh
npm run test:examples      # the examples and the features against the step patterns (this pack, the WordPress pack, webship-js)
npm run test:paths         # a feature or a scenario named on the command line runs alone
npx cucumber-js --dry-run  # no undefined and no ambiguous step
npm test                   # the suite, against the site
npm run test:must-fail     # assertions that must fail, each with its message
```

`LAUNCH_URL` points the suite at another site; `npx cucumber-js tests/features/editor.feature` runs one feature and `npx cucumber-js tests/features/editor.feature:<line>` one scenario; `FEATURES` runs a subset too; `CUCUMBER_TAGS=@critical` runs the smoke lane; `HEADLESS=false` shows the browser.

`tests/must-fail/` holds scenarios that assert something that is not true on the test site. `npm run test:must-fail` runs them and checks that each one fails at its last step, with the message it announces and a hint: a step that cannot fail proves nothing.

A run stopped half way can leave a "Suite" page or template behind; the build script puts the site back without building anything, and prints what it holds:

```bash
RESET_ONLY=1 SITE_DIR="$PWD/../elementor-site" .github/scripts/build-ddev-site.sh
COUNTS_ONLY=1 SITE_DIR="$PWD/../elementor-site" .github/scripts/build-ddev-site.sh
```

## How the steps were written

Every screen a step touches was opened in a real browser first, and the step was written from what is there: the roles and names of the accessibility tree, the labels of the panel, the stable attributes, what the builder does while it loads or saves, the exact messages. The builder's own end-to-end tests (GPL) were read for its flows and its signals; nothing of them is copied. The steps are proven on WordPress 7.2 with the page builder 4.4.3 and Hello Elementor 3.5.2, in US English, with Chromium.

The test content in [`site/content/`](site/content/) is the pack's own, under its licence.

## Sponsor

Webship-js, its step packs, Webship Workspace and its plugins are free and open source. If they help your team, please [sponsor Webship](https://webship.co/sponsor). Sponsorship keeps them working with every new release of the platforms they test.

## License

MIT

## Logo

The Elementor logo in this README comes from Simple Icons 16.37.0 (CC0-1.0), filled with the colour the set lists for the brand. The Elementor name and logo are trademarks of their owner; this pack is not affiliated with or endorsed by them.
