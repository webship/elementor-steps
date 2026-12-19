#!/usr/bin/env bash
# Builds the site the suite runs against: the latest WordPress with the free page builder plugin from the
# plugin directory, in a DDEV project of type wordpress, the way a new site starts:
#   - the page builder from the plugin directory (the free plugin only: no Pro, no licence, no account
#     at the vendor), its first-run screens and notices put away, usage tracking off;
#   - its free companion theme ("Hello Elementor", GPL, from the theme directory), the theme most sites
#     of the page builder start from;
#   - the test content of the pack (site/content/*.json, the pack's own): a "Widgets" page made with the
#     builder (heading, text, button, image, tabs, accordion, toggle, counter, progress bar, icon list,
#     alert), a saved section in the template library, the site's global colours and fonts left as the
#     builder sets them;
#   - the accounts of the suite.
#
# Settings (environment variables, all optional):
#   PROJECT_NAME        the DDEV project name                          (default elementorsteps)
#   SITE_DIR            the project folder                             (default a new temporary folder)
#   WORDPRESS_VERSION   the WordPress release                          (default latest)
#   BUILDER_VERSION     the page builder's release, from the directory  (default the latest stable)
#   PHP_VERSION         the PHP of the web container                   (default 8.4)
#   SITE_TITLE          the name of the site                           (default Webship Site)
#   MEMORY_LIMIT        a memory cap for the web and the database containers, e.g. 1g (default none)
#   START_LOCK          a lock file: `ddev start` runs under `flock -x` on it (a shared machine's router)
#   COUNTS_ONLY         1: build nothing; print what the site in SITE_DIR holds (the accounts and their roles, the
#                       pages, posts and saved templates, a hash of the builder's data of each), so a run that
#                       must leave the site as it found it can be checked with a diff
#   RESET_ONLY          1: build nothing; put the site in SITE_DIR back as the build left it, after a run
#                       that was stopped half way (the suite's pages and templates go, the test pages come
#                       back as the build made them)
#
# The accounts are configuration: this script creates them and cucumber.js names them; the features never
# create or delete an account. Each is named after its role, with one password:
#   administrator  dD.123123ddd  Administrator (the installer's account)
#   editor         dD.123123ddd  Editor: edits every page with the builder
#   author         dD.123123ddd  Author: edits their own posts with the builder
#   contributor    dD.123123ddd  Contributor: kept out of the builder by its role manager
set -euo pipefail
# No command of the build reads a terminal: a container command waits forever on an open stdin pipe.
exec < /dev/null

PROJECT_NAME="${PROJECT_NAME:-elementorsteps}"
WORDPRESS_VERSION="${WORDPRESS_VERSION:-latest}"
BUILDER_VERSION="${BUILDER_VERSION:-}"
PHP_VERSION="${PHP_VERSION:-8.4}"
SITE_TITLE="${SITE_TITLE:-Webship Site}"
PASSWORD='dD.123123ddd'
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SITE_DIR="${SITE_DIR:-$(mktemp -d)}"

mkdir -p "$SITE_DIR"
cd "$SITE_DIR"

# The test content: each JSON file of site/content is one page or template, imported by site/import.php.
import_content() {
  mkdir -p wp-content/webship-test
  cp "$REPO_DIR"/site/import.php wp-content/webship-test/
  cp "$REPO_DIR"/site/content/*.json wp-content/webship-test/
  ddev wp eval-file wp-content/webship-test/import.php
  rm -rf wp-content/webship-test
}

if [ "${COUNTS_ONLY:-}" = "1" ]; then
  ddev wp user list --fields=user_login,roles --orderby=login --format=csv | sed 's/^/account /'
  ddev wp eval 'foreach ( get_posts( array( "post_type" => array( "page", "post", "elementor_library" ), "post_status" => "any", "posts_per_page" => -1, "orderby" => "title", "order" => "ASC" ) ) as $p ) { printf( "content %s|%s|%s|%s\n", $p->post_type, $p->post_title, $p->post_status, md5( (string) get_post_meta( $p->ID, "_elementor_data", true ) ) ); }'
  ddev wp option get elementor_exclude_user_roles --format=json | sed 's/^/kept out of the builder /'
  exit 0
fi

if [ "${RESET_ONLY:-}" = "1" ]; then
  suite="$(ddev wp post list --post_type=page,post,elementor_library --post_status=any --s='Suite' --format=ids)"
  [ -n "$suite" ] && ddev wp post delete $suite --force > /dev/null
  import_content
  echo "The site is back as the build left it."
  exit 0
fi

start() {
  if [ -n "${START_LOCK:-}" ]; then flock -x "$START_LOCK" ddev start -y; else ddev start -y; fi
}

# Node.js 24, the line the workspace builds run.
ddev config --project-type=wordpress --docroot="" --project-name="$PROJECT_NAME" --php-version="$PHP_VERSION" --nodejs-version=24
if [ -n "${MEMORY_LIMIT:-}" ]; then
  printf 'services:\n  web:\n    mem_limit: %s\n  db:\n    mem_limit: %s\n' "$MEMORY_LIMIT" "$MEMORY_LIMIT" > .ddev/docker-compose.memory.yaml
fi
start
SITE_URL="$(ddev describe -j | python3 -c "import json,sys; print(json.load(sys.stdin)['raw']['primary_url'])")"

ddev wp core download --version="$WORDPRESS_VERSION"
ddev wp core install --url="$SITE_URL" --title="$SITE_TITLE" \
  --admin_user=administrator --admin_password="$PASSWORD" --admin_email=administrator@example.com --skip-email
ddev wp rewrite structure '/%postname%/'

ddev wp theme install hello-elementor --activate
ddev wp plugin install elementor ${BUILDER_VERSION:+--version="$BUILDER_VERSION"} --activate
ddev wp plugin is-active elementor

# The first-run screens and notices put away, as a site owner does once: no redirect to the onboarding,
# no tracking question, no notice that asks for anything.
ddev wp transient delete elementor_activation_redirect > /dev/null || true
ddev wp option update elementor_onboarded 1 > /dev/null
ddev wp option update elementor_tracker_notice 1 > /dev/null
ddev wp option update elementor_allow_tracking no > /dev/null
ddev wp option delete elementor_onboarding_pending > /dev/null || true
# Its AI assistant's promotion, which it shows once per site on a later visit of the builder, marked as seen.
ddev wp option update elementor_angie_guide_auto_shown yes > /dev/null
# The role manager keeps contributors out of the builder: the refusal the suite checks.
ddev wp option update elementor_exclude_user_roles '["contributor"]' --format=json > /dev/null

# The accounts of the suite (the installer's account is the administrator).
for role in editor author contributor; do
  ddev wp user create "$role" "$role@example.com" --role="$role" --user_pass="$PASSWORD" --porcelain > /dev/null
done

import_content
ddev wp elementor flush-css > /dev/null || true
ddev wp rewrite flush

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "LAUNCH_URL=$SITE_URL" >> "$GITHUB_ENV"
fi
echo "Built the site at $SITE_URL: WordPress $(ddev wp core version), the page builder $(ddev wp plugin get elementor --field=version), theme $(ddev wp theme list --status=active --field=name)"
