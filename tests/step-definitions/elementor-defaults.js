'use strict';

// What this pack brings along for every scenario. Not a step file.
//
//   1. The WordPress pack's steps. A project installs this pack alone: the
//      login by a handle of the users registry, the administration screens,
//      menus and notices, the block editor, the REST API and the feeds come
//      from @webship-js/wordpress-steps, which this package depends on and
//      loads here, so one `require` glob in cucumber.js is enough. A project
//      that lists the WordPress pack's glob as well is fine while npm installed
//      one copy of it (Node loads a file once); a second, nested copy (the
//      project pins another release line of it) registers every WordPress step
//      twice, so drop that glob then (see README).
//
//   2. The page builder's administration screens, added to the WordPress
//      pack's list of named screens: `Given I am on the "Saved templates"
//      admin screen` opens the saved templates, as `the "Plugins" admin screen`
//      opens the plugins.
//
//   3. After each scenario: the pages, posts and saved templates it made are
//      deleted again (through the REST API, as the account that made them), so
//      a run leaves the site as it found it.

const fs = require('fs');
const path = require('path');
const { After } = require('@cucumber/cucumber');

const WORDPRESS_STEPS_DIR = path.join(path.dirname(require.resolve('@webship-js/wordpress-steps/package.json')), 'tests', 'step-definitions');
for (const file of fs.readdirSync(WORDPRESS_STEPS_DIR).filter((f) => f.endsWith('.js')).sort()) {
  require(path.join(WORDPRESS_STEPS_DIR, file));
}

const { addAdminScreens } = require('@webship-js/wordpress-steps/tests/step-definitions/wordpress-helpers');
const { removeMade } = require('./elementor-helpers');

// The screens of the page builder's administration, by the name a person reads
// on the screen, lower case.
const BUILDER_ADMIN_SCREENS = {
  'page builder home': '/wp-admin/admin.php?page=elementor-home',
  'page builder settings': '/wp-admin/admin.php?page=elementor-settings',
  'page builder tools': '/wp-admin/admin.php?page=elementor-tools',
  'page builder system info': '/wp-admin/admin.php?page=elementor-system-info',
  'role manager': '/wp-admin/admin.php?page=elementor-role-manager',
  'saved templates': '/wp-admin/edit.php?post_type=elementor_library&tabs_group=library',
};
addAdminScreens(BUILDER_ADMIN_SCREENS, { source: '@webship-js/elementor-steps' });

After(async function () {
  if (!this.builderMade || !this.builderMade.length) return;
  const failed = await removeMade(this);
  if (failed.length) {
    console.warn(`[elementor-steps] Could not delete what the scenario made: ${failed.join(', ')}. The build script's RESET_ONLY=1 removes every "Suite" page and template.`);
  }
});

module.exports = { WORDPRESS_STEPS_DIR, BUILDER_ADMIN_SCREENS };
