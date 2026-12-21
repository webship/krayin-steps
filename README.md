<p align="center"><img src="https://raw.githubusercontent.com/webship/krayin-steps/2.0.x/assets/logo.svg" alt="Sales pipeline logo" width="160"></p>

# krayin-steps

[![Test](https://github.com/webship/krayin-steps/actions/workflows/test.yml/badge.svg)](https://github.com/webship/krayin-steps/actions/workflows/test.yml)

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/krayin-steps) · [GitHub](https://github.com/webship/krayin-steps) · [Issues](https://github.com/webship/krayin-steps/issues) · [Changelog](https://github.com/webship/krayin-steps/blob/2.0.x/CHANGELOG.md) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

Cucumber step definitions for testing sales sites made with Krayin CRM (2.2), with
[webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser automation harness built on Playwright and
Cucumber-js. The pack covers what the CRM gives every sales team:

- **the session**: the sign-in form and its refusal, who is signed in (the account page), signing out;
- **roles and access**: the main menu each role gets, and the site's refusal of a page a role may not open;
- **lists and forms**: searching a list, its rows and what they show, opening, editing and deleting a row, the mass
  actions of selected rows, filling in a record form by its labels (lookups, selects, checkboxes, text), the errors
  under its fields and the notice after a save;
- **leads**: a lead made for a person, the pipeline board and its stages, a lead moved from stage to stage (by
  dragging its card, or from the lead's page), won with a value or lost with a reason;
- **persons, organizations, products and quotes**: the lists, a person refused (required, already taken), changed and
  removed, a quote with a product line;
- **activities**: a note, a call, a meeting or a lunch scheduled with a participant, the activity tabs, an activity
  marked as done, removed;
- **mail**: a mail sent from a lead to a person, in the local mail catcher, moved to the trash and deleted;
- **settings**: pipelines and their stages, users, roles and their permissions, groups, attributes shown on the forms,
  web forms with their public page.

Each step waits for what a person waits for (the next page, a dialog, a notice, a toast, the answer of the site to a
drag on the board). No step waits on the clock. Every wait has a ceiling from the configuration: webship-js's
`waitBudget` (`worldParameters.timeouts.lookup`, `.step` and `.page`), and the pack's `worldParameters.crm.flowWait`
(seconds, for a step that runs a whole flow, past the 45 second step timeout) and `crm.mailWait` (seconds, for a mail
to reach the mail catcher).

No step phrase names the system: a scenario reads `When I move the lead "Bluefield website refresh" to the "Won" stage
with the won value "5000"` and `Then the "Follow Up" stage should hold 1 lead`.

Krayin CRM is under the MIT licence. The pack's test data (in [`site/`](site)) is made up: three accounts, two
organizations, three persons, three products and three leads on the default pipeline.

CI builds that site with [DDEV](https://ddev.com) on the runner, runs the whole suite against it twice on every push and
pull request (Node.js 24 and 26), checks after each run that the site holds what it held before, then runs the
assertions that must fail. See [The test site](#the-test-site) and
[`.github/workflows/test.yml`](.github/workflows/test.yml).

## Logging in first

Most scenarios start by signing in, so these are the steps to know first:

| Step | What it does |
| --- | --- |
| `Given I am a logged in user with the "manager" user` | Signs in as an account of the users registry, by its handle. The first time in a run through the sign-in form, then its session is put back |
| `When I log in as "sales" with the sign-in form` | A new session through the sign-in form; fails when the site refuses it |
| `When I sign in with the email "sales@example.com" and the password "…"` | Sends the sign-in form as typed and asserts nothing: for scenarios about the sign-in itself |
| `Then the sign-in should be refused with "The credentials do not match our records."` | The refusal on the sign-in form |
| `Given I am an anonymous user` | webship-js's own: the browser forgets its session |
| `Then I should be signed in as "sales"` / `Then I should be signed in` / `should not be signed in` | The account page names the account's email address |
| `When I sign out` | The account menu of the page header, then "Sign Out" |
| `Then I should see the sign-in form` / `should not see` | The CRM's sign-in form |

```gherkin
Scenario: An account signs in and out
  When I log in as "sales" with the sign-in form
  Then I should be signed in as "sales"
  When I sign out
  Then I should not be signed in
```

## From nothing to a green run

What the machine needs: Docker, [DDEV](https://ddev.com), git, and Node.js 24 or later with npm. The site runs in one
DDEV project (a web and a database container, about 700 MB of memory together).

**1. The site.** Either way makes the same site: Krayin CRM 2.2.8 with the accounts `administrator`, `manager` and
`sales` (each `@example.com`), a role and a group for them, and the made-up contacts, products and leads (see
[The test site](#the-test-site)).

The pack's own build script (the one CI runs) makes it in a DDEV project; its accounts have the password
`dD.123123ddd`:

```bash
git clone https://github.com/webship/krayin-steps.git
SITE_DIR="$PWD/krayin-site" krayin-steps/.github/scripts/build-ddev-site.sh
```

The site answers at `https://krayinsteps.ddev.site`, its admin at `https://krayinsteps.ddev.site/admin`.

In the [Webship Workspace](https://github.com/webship/workspace) (container-based, DDEV by default), its plugin for this
system builds the same site in a sites folder and wires this pack into the testing setup of the site. Its accounts are
the same three, with the workspace's shared password. A new workspace has the `dev/` sites folder:

```bash
bash core/scripts/plugins.sh --require @webship.co/workspace-krayin --with-needs
bash core/scripts/plugins.sh --activate krayin --with-needs
bash core/scripts/plugins.sh --install krayin
bash dev/cmd-krayin-project.sh krayinsite --install --add-users
bash dev/cmd-tools-testing.sh krayinsite --run
```

That site answers at `https://krayinsite.ddev.site`.

**2. A test project.**

```bash
mkdir crm-tests && cd crm-tests
npm init -y
npm install --save-dev webship-js @webship-js/krayin-steps
npx init-webship-js
```

**3. `cucumber.js`.** Add the pack's step definitions after webship-js's own, and give the world its parameters:

```javascript
requireModule: ['tsx/cjs'],
require: [
  'node_modules/webship-js/tests/step-definitions/**/*.js',
  'node_modules/@webship-js/krayin-steps/tests/step-definitions/**/*.js',
],
tags: process.env.CUCUMBER_TAGS || 'not @wip and not @must-fail',
worldParameters: {
  // The browser logs "Failed to load resource ... status of N" for a page that answers with an error status: the
  // refusal page a role may not open (401), a page that does not exist (404), a form the site refuses (422).
  javascript: { mode: 'warn', levels: ['error'], ignore: 'status of (400|401|403|404|422)' },
  launchUrl: process.env.LAUNCH_URL || 'https://krayinsteps.ddev.site',
  users: {
    administrator: { email: 'administrator@example.com', password: process.env.CMS_ADMINISTRATOR_PASSWORD || 'dD.123123ddd', name: 'Ada Admin' },
    manager: { email: 'manager@example.com', password: process.env.CMS_MANAGER_PASSWORD || 'dD.123123ddd', name: 'Mina Manager' },
    sales: { email: 'sales@example.com', password: process.env.CMS_SALES_PASSWORD || 'dD.123123ddd', name: 'Sam Sales' },
  },
  // The mail catcher (the default is the site's address on port 8026, DDEV's).
  mailUrl: process.env.MAIL_URL || null,
  // The ceilings of the waits, in ms (webship-js's waitBudget; WEBSHIP_WAIT_LOOKUP, _STEP and _PAGE win).
  timeouts: { lookup: 5000, step: 15000, page: 30000 },
  // A whole flow of one step and a mail reaching the mail catcher, in seconds (WEBSHIP_CRM_FLOW_WAIT and
  // WEBSHIP_CRM_MAIL_WAIT win; without them, the page length).
  crm: { flowWait: 120, mailWait: 30 },
  // … webship-js's own parameters (minWaitTime, screenshot …)
},
```

This repository's own [`cucumber.js`](cucumber.js) is a whole example.

**4. A feature.** Copy one of the pack's features (they ship in
`node_modules/@webship-js/krayin-steps/tests/features/`) into your `tests/features/`, or write one:

```gherkin
Feature: The pipeline board
  Scenario: The board shows the leads in their stages
    Given I am a logged in user with the "administrator" user
    When I open the "Leads" screen
    Then the board should show the pipeline "Default Pipeline"
    And the "Follow Up" stage should hold the lead "Cedar annual support"
```

**5. Run.** Set `LAUNCH_URL` to the site's address (the default is the build script's), and run:

```bash
LAUNCH_URL=https://krayinsteps.ddev.site npx cucumber-js
LAUNCH_URL=https://krayinsite.ddev.site npx cucumber-js         # the Workspace's site
npx cucumber-js tests/features/leads.feature                    # one feature
CUCUMBER_TAGS=@leads npx cucumber-js                            # one tag
```

## Install

```bash
npm install --save-dev webship-js @webship-js/krayin-steps
```

Then add its steps to `cucumber.js`, after those of webship-js, as in [From nothing to a green run](#from-nothing-to-a-green-run).

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the
[`@webship.co/workspace-krayin`](https://github.com/webship/workspace-krayin) plugin builds a site and wires this pack
into its tests: see [its Install section](https://github.com/webship/workspace-krayin#install).

## Steps

Each step's JSDoc in [`tests/step-definitions/`](tests/step-definitions) gives five ways to write it and what it says
when it fails.

### Screens and access

| Step | What it does |
| --- | --- |
| `When I open the "Leads" screen` | Opens a screen of the admin by its name: Dashboard, Leads, Leads list, New lead, Quotes, New quote, Activities, Inbox, Sent mail, Mail trash, Persons, New person, Organizations, New organization, Products, New product, Settings, Groups, Roles, New role, Users, Pipelines, New pipeline, Sources, Types, Attributes, New attribute, Web forms, New web form, Tags, My account |
| `Then I should be refused access to the page` / `should not be refused` | The site's refusal page ("Oops! Looks like you're not allowed to access this page.") |
| `Then the main menu should offer "Settings"` / `should not offer` | The main menu of the admin, which depends on the role |

### Lists and forms

| Step | What it does |
| --- | --- |
| `When I search the list for "Lina"` | The search box of a list, and its new rows |
| `Then the list should show the row "Lina Hart"` / `should not show` | A row of the list holds the text |
| `Then the list should show 3 rows` / `Then the list should show 3 rows on the page` | The total the list counts, or the rows on its page |
| `Then the row "Omar Vale" should show "Cedar Works"` / `should not show` | The cells of a row |
| `When I open the row "…"` / `When I edit the row "…"` / `When I delete the row "…"` | The view, edit or delete icon of a row; a delete is confirmed |
| `Then the row "…" should offer to be deleted` / `should not offer` | The delete icon of a row, which depends on the role |
| `Given the "Persons" list has no row "Webship test person"` | Removes the rows a stopped run left behind |
| `When I select the row "…"` / `When I apply "Moved To Trash" to the selected rows` | The mass actions of a list, confirmed |
| `When I fill in the record form with:` and a table `\| label \| value \|` | Fills in the fields of a form (or the open dialog) by their labels: lookups, selects, checkboxes and text |
| `Then the "Emails" field should hold "…"` | The value of a field |
| `When I save the form with "Save Person"` | The button of the form, and the site's answer |
| `Then the "Emails" field should show the error "The Emails field is required"` | The error under a field |
| `Then I should see the notice "Person created successfully."` | The toast after a save or a delete |

### Leads and the board

| Step | What it does |
| --- | --- |
| `When I create the lead "…" for the person "Lina Hart"` / `… with:` and a table | The new-lead form, the person chosen, the other fields by their labels, saved |
| `Then the board should show the pipeline "Default Pipeline"` / `When I switch the board to the pipeline "…"` | The pipeline of the board |
| `Then the "New" stage should hold the lead "…"` / `should not hold` / `Then the "Won" stage should hold 0 leads` | The cards of a column of the board |
| `When I search the board for "Cedar"` | The search of the board |
| `When I move the lead "…" to the "Follow Up" stage` | Drags its card to the column, and waits for the site to keep it |
| `When I move the lead "…" to the "Won" stage with the won value "1500"` / `… "Lost" stage with the reason "…"` | The same, and the details the site asks for a won or lost lead |
| `When I open the lead "…"` | The lead's page |
| `Then the lead should be in the "Won" stage` | The stage bar of the lead's page |
| `When I change the stage of the lead to "Prospect"` / `When I mark the lead as won with the value "…"` / `… as lost with the reason "…"` | The stage bar, and the won/lost dialog |
| `Then the lead should show "Sales Owner" as "Sam Sales"` | An attribute of the lead's page |

### Activities and mail

| Step | What it does |
| --- | --- |
| `When I add the note "…"` | A note on the open lead or person |
| `When I schedule the "Meeting" activity "…" from "2027-01-05 10:00" to "2027-01-05 10:30" with "Ada Admin"` | A call, meeting or lunch, with an optional participant (an account's name) |
| `Then the activities should list "…"` / `Then the "Calls" activities should list "…"` / `should not list` | The activities of the page, or one of their tabs |
| `When I mark the activity "…" as done` / `Then the activity "…" should be done` / `should not be done` | The activity's menu, confirmed |
| `When I delete the activity "…"` | The activity's menu, confirmed |
| `When I send the mail "…" with the text "…"` / `When I send the mail "…" to "lina.hart@example.com" with the text "…"` | The mail form of the open lead or person |
| `Then a mail "…" should reach "lina.hart@example.com"` / `should reach "administrator"` | A mail of this scenario in the mail catcher, to an address or an account (by its handle) |
| `When I remove the mails of this scenario from the mail catcher` | Removes them |

### Quotes

| Step | What it does |
| --- | --- |
| `When I create the quote "…" for the person "Lina Hart" with 3 of the product "Starter Plan"` / `… and:` and a table | The new-quote form, a product line, the other fields by their labels, saved |

### Settings

| Step | What it does |
| --- | --- |
| `When I tick the permission "Leads > View" of the role form` / `untick` / `Then the permission "…" of the role form should be ticked` / `should not be ticked` | The permission tree of a role |
| `When I add the stage "Qualified" with the probability "30" to the pipeline form` / `Then the pipeline form should list the stages "New, Qualified, Won, Lost"` | The stages of a pipeline |
| `When I open the public page of the web form "…"` / `When I send the web form with "Submit"` / `Then the web form should answer "Thank you."` | A web form's public page, sent, and its answer |

## Rules of a suite

- **Accounts are configuration.** The build makes them; a scenario never creates or deletes one.
- **What a scenario makes, it removes**: a lead, a person, a quote, an activity, a mail, a pipeline, a role, a group,
  an attribute or a web form is removed at the end of its scenario, and one an earlier stopped run left behind is removed
  first (`the "…" list has no row "…"`). Name it "Webship test …": the build's `TIDY_ONLY=1` removes those too.
- **The made-up records of the build are read, never changed.**
- **Mail only goes to the mail catcher.** The persons have `example.com` and `example.org` addresses.

## What the site does that a suite meets

- The lists are components that load their rows after the page; a search asks the site again. The steps wait for the
  rows.
- The board is dragged, not clicked: a card dropped on a column is kept by a request of its own, which the steps wait
  for. A won or lost stage asks for its details in a dialog first.
- The site keeps the stage of a won lead, its close date and a lost lead's reason, but not the value typed in the won
  dialog: the lead keeps its estimated value.
- A meeting with no participant is refused once any other activity is scheduled ("Participants have another meeting at
  this time."): give it a participant.
- A page a role may not open answers with the site's refusal page (HTTP 401).
- Deleting a lead keeps the changelog entries the site wrote for it.

## Users and roles

| User | Role | What they can do |
| --- | --- | --- |
| `administrator` | Administrator | Everything, sees every record |
| `manager` | Sales Manager | Everything but the settings, sees the records of the group "Sales Team" |
| `sales` | Sales | Leads, contacts, activities and mail; no deletes, no quotes, no settings; sees their own records |

## The test site

The build script [`.github/scripts/build-ddev-site.sh`](.github/scripts/build-ddev-site.sh) makes the site in a DDEV
project of type `laravel` served by nginx, PHP 8.3, MariaDB, each container capped at 1 GB:

1. `composer create-project krayin/laravel-crm 2.2.8`, the release from its package registry;
2. the CRM's own installer (`php artisan krayin-crm:install`), without its default account; the site in production
   mode after it;
3. the address of the site, its time zone and mail to DDEV's mail catcher in `.env`;
4. the test data, made with the CRM's own classes by
   [`site/tools/webship-test-setup.php`](site/tools/webship-test-setup.php): the roles "Sales Manager" and "Sales",
   the group "Sales Team", the three accounts, the organizations Bluefield Trading and Cedar Works, the persons Lina
   Hart, Omar Vale and Maya Stone, the products Starter Plan, Growth Plan and Support Hours, the leads "Bluefield website
   refresh", "Cedar annual support" and "Stone consulting", and a call on the first lead.

The test data tool ships in the npm package too (`site/`): the Webship Workspace's builder takes it from there.

Settings: `PROJECT_NAME`, `SITE_DIR`, `PHP_VERSION`, `APP_VERSION`, `ACCOUNT_PASSWORD`, `MEMORY_LIMIT`, `START_LOCK`;
`ACCOUNTS_ONLY=1` makes the accounts again, `COUNTS_ONLY=1` prints what the site holds, `TIDY_ONLY=1` removes the
records a stopped run left behind.

## Not covered

- The mail inbox fed from a mail server (IMAP), the mail templates and the automations (workflows), the data
  transfer (imports), the dashboard's charts, file uploads on an activity, the lead's products tab, email and web form
  integrations with outside services, the translations and other locales than English.

## Licence

MIT, see [LICENSE](LICENSE).

---

Logo: [Simple Icons](https://simpleicons.org) 16.37.0 has no icon for this system; the pack shows a plain sales
pipeline mark drawn for it (a funnel, #0E7C86).
