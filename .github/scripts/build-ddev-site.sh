#!/usr/bin/env bash
# Builds the site the suite runs against: the open-source CRM at a pinned
# release, made with `composer create-project` from its release on Packagist and
# installed with its own installer command, in a DDEV project of type laravel on
# the project's MariaDB, in production mode. Then the test data of this pack
# (site/tools/webship-test-setup.php, run with the application's own classes):
# the accounts below, a role and a group for them, and made-up persons,
# organizations, products and leads. Mail goes to the project's mail catcher.
#
# Settings (environment variables, all optional):
#   PROJECT_NAME       the DDEV project name                      (default krayinsteps)
#   SITE_DIR           the project folder                         (default a new temporary folder)
#   PHP_VERSION        the PHP of the web container               (default 8.3)
#   APP_VERSION        the release of the application             (default 2.2.8)
#   ACCOUNT_PASSWORD   the password of the accounts below         (default the workspace's shared test password)
#   ACCOUNTS_ONLY      1: build nothing, make the accounts of the site in SITE_DIR again
#   COUNTS_ONLY        1: build nothing, print what the site holds, to compare runs
#   TIDY_ONLY          1: build nothing, remove what a stopped run left behind ("Webship test ...")
#   MEMORY_LIMIT       the memory cap of each container           (default 1g; "" for none)
#   START_LOCK         a lock file: `ddev start` runs under `flock -x` on it (machines with several builds at once)
#
# The accounts are configuration: this script creates them and cucumber.js names
# them; the features never create or delete users. Each signs in with its e-mail
# address.
#   administrator  administrator@example.com  the Administrator role, sees everything
#   manager        manager@example.com        the Sales Manager role (everything but the settings), sees its group
#   sales          sales@example.com          the Sales role (leads, contacts, activities, mail), sees its own
#
# Only the open-source release is installed: no paid service, no sign-in to any
# service.
set -euo pipefail

PROJECT_NAME="${PROJECT_NAME:-krayinsteps}"
PHP_VERSION="${PHP_VERSION:-8.3}"
APP_VERSION="${APP_VERSION:-2.2.8}"
MEMORY_LIMIT="${MEMORY_LIMIT-1g}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SITE_DIR="${SITE_DIR:-$(mktemp -d)}"
DEFAULT_PASSWORD='dD.123123ddd'

# The password goes to the container in a file only its owner reads, never on a
# command line; the file is removed right after.
setup_tool() {
  cp "$REPO_DIR/site/tools/webship-test-setup.php" webship-test-setup.php
  (umask 077; printf '%s\n' "${ACCOUNT_PASSWORD:-$DEFAULT_PASSWORD}" > .webship-test-password)
  local status=0
  ddev exec "WEBSHIP_TEST_PASSWORD_FILE=.webship-test-password php webship-test-setup.php $1" < /dev/null || status=$?
  rm -f .webship-test-password webship-test-setup.php
  return "$status"
}

mkdir -p "$SITE_DIR"
cd "$SITE_DIR"

if [ "${ACCOUNTS_ONLY:-}" = "1" ]; then setup_tool users; exit 0; fi
if [ "${COUNTS_ONLY:-}" = "1" ]; then setup_tool counts; exit 0; fi
if [ "${TIDY_ONLY:-}" = "1" ]; then setup_tool tidy; exit 0; fi

# Node.js 24, the line of the Webship Workspace (the site itself needs none: the
# release carries its built assets).
ddev config --project-type=laravel --docroot=public --project-name="$PROJECT_NAME" --php-version="$PHP_VERSION" --nodejs-version=24 --webserver-type=nginx-fpm
if [ -n "$MEMORY_LIMIT" ]; then
  cat > .ddev/docker-compose.memory.yaml <<YAML
# The memory cap of the containers of this project.
services:
  web:
    mem_limit: ${MEMORY_LIMIT}
  db:
    mem_limit: ${MEMORY_LIMIT}
YAML
fi
if [ -n "${START_LOCK:-}" ]; then
  flock -x "$START_LOCK" ddev start -y < /dev/null
else
  ddev start -y < /dev/null
fi
SITE_URL="$(ddev describe -j | python3 -c "import json,sys; print(json.load(sys.stdin)['raw']['primary_url'])")"

# The release, from Packagist.
ddev composer create-project "krayin/laravel-crm:${APP_VERSION}" --no-dev --prefer-dist --no-interaction < /dev/null

# The settings of the site in its .env: written to a file first, then merged by
# PHP in the container (values with spaces need no shell quoting).
: > .webship-env
set_env() { printf '%s=%s\n' "$1" "$2" >> .webship-env; }
set_env APP_NAME '"Webship CRM"'
set_env APP_ENV local
set_env APP_DEBUG false
set_env APP_URL "$SITE_URL"
set_env APP_TIMEZONE UTC
set_env DB_CONNECTION mysql
set_env DB_HOST db
set_env DB_PORT 3306
set_env DB_DATABASE db
set_env DB_USERNAME db
set_env DB_PASSWORD db
set_env MAIL_MAILER smtp
set_env MAIL_HOST localhost
set_env MAIL_PORT 1025
set_env MAIL_ENCRYPTION null
set_env MAIL_FROM_ADDRESS crm@example.com
set_env MAIL_FROM_NAME '"Webship CRM"'
ddev exec 'php -r '"'"'$env = file_get_contents(".env"); foreach (file(".webship-env", FILE_IGNORE_NEW_LINES) as $line) { [$k] = explode("=", $line, 2); $env = preg_match("/^$k=.*$/m", $env) ? preg_replace("/^$k=.*$/m", addcslashes($line, "\\$"), $env) : rtrim($env, "\n")."\n$line\n"; } file_put_contents(".env", $env);'"'"'' < /dev/null
rm -f .webship-env

# The installer: tables, the data every new site starts with (pipeline, stages,
# sources, types, attributes, the Administrator role), the published assets.
# The accounts come from the test setup below, not from its prompts. The site
# is in the local mode while it runs (in production the installer refuses to
# make the tables), then in production.
ddev exec "php artisan krayin-crm:install --skip-env-check --skip-admin-creation --no-interaction" < /dev/null > /dev/null
ddev exec "sed -i 's/^APP_ENV=.*/APP_ENV=production/' .env" < /dev/null

setup_tool setup
ddev exec "php artisan optimize:clear > /dev/null && php artisan config:cache > /dev/null && php artisan route:cache > /dev/null" < /dev/null

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "LAUNCH_URL=$SITE_URL" >> "$GITHUB_ENV"
fi
echo "Built release ${APP_VERSION} at $SITE_URL (sign in: $SITE_URL/admin/login)"
