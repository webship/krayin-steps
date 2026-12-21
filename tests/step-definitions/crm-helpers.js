'use strict';

// Shared helpers for the step files of this pack.
//
// Not a step file: it registers no step definitions and no hooks. It holds the
// plumbing the steps use and that a project can require for its own steps: the
// wait budget, the addresses of the admin, the users registry and the session
// cache, the sign-in form, the fields of the record forms (found by their
// labels, the way a person finds them), the lookups ("Click to add"), the data
// grids (search, rows, their actions), the notices, and the mail catcher.
//
// The admin is a set of server-rendered pages with page components on them: a
// list loads its rows after the page (a request to its own address with
// `pagination[...]`), the pipeline board loads its cards (`/admin/leads/get`),
// a form checks its fields in the browser before it is sent, a dialog sends its
// form in the background. A step waits for what a person waits for (the rows,
// the cards, the notice, the answer of the request), never on the clock.
//
// Everything builds on webship-js's own helpers (`friendly`, `gotoUrl`,
// `clickLocator`, `fillLocator`, `setChecked`, `eventually`, `waitBudget`) so the
// steps fail the way the core webship-js steps do: what was expected, what was
// found, a hint. Every length comes from the configuration (`waitBudget`, and
// `worldParameters.crm.flowWait` for a whole flow), never from the code.

const webship = require('webship-js/tests/step-definitions/webship');
const { getLastResponse } = require('webship-js/tests/step-definitions/response.steps');

const {
  friendly, isTimeout, waitBudget, gotoUrl, clickLocator, fillLocator, setChecked, withinTimeLimit,
} = webship;

/**
 * The per-assertion wait budget: `minWaitTime.page` from cucumber.js, at least
 * webship-js's `waitBudget(world, 'step')` (`WEBSHIP_WAIT_STEP`, then
 * `worldParameters.timeouts.step`, 10 seconds by default; this pack's
 * cucumber.js sets 15).
 */
function budget(world) {
  return Math.max((world && world.minWaitTime && world.minWaitTime.page) || 0, waitBudget(world, 'step'));
}

/**
 * How long a look for something that shows at once or not at all may take:
 * webship-js's `waitBudget(world, 'lookup')` (`worldParameters.timeouts.lookup`,
 * 5 seconds by default).
 */
function lookup(world) {
  return waitBudget(world, 'lookup');
}

/**
 * How long a whole flow of one step may take (signing in, filling in and
 * saving a form, sending a mail): `WEBSHIP_CRM_FLOW_WAIT` (seconds), then
 * `worldParameters.crm.flowWait` (seconds), then webship-js's
 * `waitBudget(world, 'page')`. Such a step is defined with `flow()`.
 */
function flowWait(world) {
  const seconds = Number(process.env.WEBSHIP_CRM_FLOW_WAIT)
    || Number(world && world.parameters && world.parameters.crm && world.parameters.crm.flowWait);
  return seconds > 0 ? seconds * 1000 : waitBudget(world, 'page');
}

/**
 * How long a mail may take to reach the mail catcher: `WEBSHIP_CRM_MAIL_WAIT`
 * (seconds), then `worldParameters.crm.mailWait` (seconds), then webship-js's
 * `waitBudget(world, 'page')`.
 */
function mailWait(world) {
  const seconds = Number(process.env.WEBSHIP_CRM_MAIL_WAIT)
    || Number(world && world.parameters && world.parameters.crm && world.parameters.crm.mailWait);
  return seconds > 0 ? seconds * 1000 : waitBudget(world, 'page');
}

/**
 * The code of a step that runs a whole flow, past webship-js's 45 second step
 * timeout when the configuration says so: defined with webship-js's
 * `OWN_LENGTH`, it is bounded by `withinTimeLimit(flowWait(world))`. Keeps the
 * number of arguments of the step's function (cucumber-js checks it).
 */
function flow(code) {
  const wrapped = function flowStep(...args) {
    return withinTimeLimit(flowWait(this), 'The step', () => code.apply(this, args));
  };
  Object.defineProperty(wrapped, 'length', { value: code.length });
  return wrapped;
}

/** For a wait whose running out the step reads itself (a response that may not come): only a timeout is let go. */
function timeoutIsFine(error) {
  if (!isTimeout(error)) throw error;
  return null;
}

/** Click a located element with webship-js's `clickLocator`, within the wait budget; the failure says why not. */
async function click(world, locator, name, hint) {
  await clickLocator(world.page, locator, name, { world, timeout: budget(world), hint });
}

/** Escape a literal string for use in a RegExp. */
function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** White space collapsed and trimmed. */
function clean(text) {
  return String(text === null || text === undefined ? '' : text).replace(/\s+/g, ' ').trim();
}

/** A label as a person reads it: without the "*" of a required field and the "($)" of an amount. */
function labelText(text) {
  return clean(String(text || '').replace(/\*/g, '').replace(/\([^)]*\)\s*$/, ''));
}

/** A list for an error message: `"a", "b", "c"` or `(none)`. */
function listed(values) {
  const items = [...new Set((values || []).map(clean).filter(Boolean))];
  return items.length ? items.map((item) => `"${item}"`).join(', ') : '(none)';
}

/** The site root without a trailing slash. */
function siteRoot(world) {
  return String(world.launchUrl || (world.parameters && world.parameters.launchUrl) || '').replace(/\/+$/, '');
}

/** An address of the admin: `adminUrl(world, 'leads')` gives https://site/admin/leads. */
function adminUrl(world, path) {
  return `${siteRoot(world)}/admin${path ? `/${String(path).replace(/^\/+/, '')}` : ''}`;
}

/**
 * The screens of the admin a step opens by name, as the main menu and the
 * settings page name them.
 */
const SCREENS = {
  dashboard: 'dashboard',
  leads: 'leads',
  'leads list': 'leads?view_type=table',
  'new lead': 'leads/create',
  quotes: 'quotes',
  'new quote': 'quotes/create',
  activities: 'activities',
  inbox: 'mail/inbox',
  'sent mail': 'mail/sent',
  'mail trash': 'mail/trash',
  persons: 'contacts/persons',
  'new person': 'contacts/persons/create',
  organizations: 'contacts/organizations',
  'new organization': 'contacts/organizations/create',
  products: 'products',
  'new product': 'products/create',
  settings: 'settings/settings',
  groups: 'settings/groups',
  roles: 'settings/roles',
  'new role': 'settings/roles/create',
  users: 'settings/users',
  pipelines: 'settings/pipelines',
  'new pipeline': 'settings/pipelines/create',
  sources: 'settings/sources',
  types: 'settings/types',
  attributes: 'settings/attributes',
  'new attribute': 'settings/attributes/create',
  'web forms': 'settings/web-forms',
  'new web form': 'settings/web-forms/create',
  tags: 'settings/tags',
  'my account': 'account',
};

/** The path of a screen by its name, or a friendly error that lists the names. */
function screenPath(name) {
  const key = clean(name).toLowerCase();
  if (Object.prototype.hasOwnProperty.call(SCREENS, key)) return SCREENS[key];
  throw friendly({
    message: `No screen "${name}". Screens: ${listed(Object.keys(SCREENS))}.`,
    hint: 'Name a screen of the main menu or of the settings page ("Leads", "Persons", "Pipelines"), or open its address with webship-js\'s "I go to".',
  });
}

/**
 * Open an address with webship-js's `gotoUrl` (friendly errors for a site that
 * does not answer, a load again after a network change) and wait for the page
 * to load; returns the answer of the page (`{ status, url, headers }`, webship-js's
 * `getLastResponse`).
 */
async function open(world, url) {
  await gotoUrl(world.page, url);
  await world.page.waitForLoadState('load', { timeout: budget(world) }).catch(timeoutIsFine);
  return getLastResponse(world);
}

const READ_FAILED = Symbol('the read failed');

/**
 * Wait until `read()` gives a value `check()` accepts, and return it, with
 * webship-js's `eventually`; fail with `explain(lastValue)` (a friendly error,
 * in the step's own words) when the budget runs out. A read that throws gives
 * `{ error }` to `explain`. A read must not wait for an element: it runs inside
 * the wait.
 */
async function eventually(world, read, check, explain, timeout) {
  let value;
  try {
    return await webship.eventually(world, async () => {
      try {
        value = await read();
      } catch (e) {
        value = { error: e, [READ_FAILED]: true };
      }
      return value;
    }, (v) => !(v && v[READ_FAILED]) && check(v), { timeout: timeout || budget(world) });
  } catch (e) {
    throw await explain(value);
  }
}

// ---------------------------------------------------------------------------
// Accounts and sessions
// ---------------------------------------------------------------------------

/** An account of the users registry (`worldParameters.users`), by its handle. */
function resolveUser(world, handle) {
  const users = (world.parameters && world.parameters.users) || {};
  const entry = users[handle];
  if (!entry) {
    throw friendly({
      message: `The user "${handle}" is not in the users registry. Known users: ${Object.keys(users).join(', ') || '(none)'}.`,
      hint: `Add it to worldParameters.users in cucumber.js: users: { ${handle}: { email: '${handle}@example.com', password: process.env.CMS_${String(handle).toUpperCase()}_PASSWORD, name: 'Given Family' } }. The account itself is made by the build of the site, never by a feature.`,
    });
  }
  const email = entry.email || entry.username;
  if (!email || !entry.password) {
    throw friendly({
      message: `The user "${handle}" has no ${entry.password ? 'email address' : 'password'} in the users registry.`,
      hint: `Set worldParameters.users.${handle}.email and .password in cucumber.js: an account signs in with its email address.`,
    });
  }
  return { handle, email, password: entry.password, name: entry.name || '' };
}

const SESSIONS = new Map();

/** Session reuse is on unless `worldParameters.reuseSessions` is false. */
function reuseSessions(world) {
  return !(world.parameters && world.parameters.reuseSessions === false);
}

const LOGIN_HINT = 'The sign-in form is at /admin/login: the fields "Email Address" and "Password" and the "Sign In" button. Check launchUrl in cucumber.js.';

/** The notices (toasts) on the page, newest last: "Success: Lead created successfully." */
async function notices(world) {
  return world.page.locator('div.fixed.bottom-5 > div').filter({ visible: true }).evaluateAll((els) => els.map((el) => {
    const parts = [...el.querySelectorAll('p')].map((p) => p.textContent.replace(/\s+/g, ' ').trim());
    return parts.length > 1 ? `${parts[0]}: ${parts.slice(1).join(' ')}` : parts.join(' ');
  })).catch(() => []);
}

/** The error messages under the fields of the forms on the page. */
async function fieldErrors(world) {
  return world.page.locator('p.text-red-600, p.text-red-500').filter({ visible: true }).allInnerTexts().then((all) => all.map(clean).filter(Boolean)).catch(() => []);
}

/** Who is signed in: the email address of the account page, or '' for a visitor (the account page is opened). */
async function signedInAs(world) {
  await open(world, adminUrl(world, 'account'));
  if (/\/admin\/login/.test(world.page.url())) return '';
  const email = world.page.locator('input#email[name="email"]');
  const shown = await email.waitFor({ state: 'attached', timeout: budget(world) }).then(() => true, timeoutIsFine);
  return shown ? clean(await email.inputValue()) : '';
}

/**
 * Send the sign-in form with an email address and a password; returns the
 * refusal of the page ('' when the site took the login and left the form).
 */
async function submitLogin(world, { email, password }) {
  const page = world.page;
  await open(world, adminUrl(world, 'login'));
  if (!/\/admin\/login/.test(page.url())) {
    // Still signed in: the site skips the form. Sign out first.
    await world.page.context().clearCookies();
    await open(world, adminUrl(world, 'login'));
  }
  const field = page.getByRole('textbox', { name: 'Email Address' });
  await field.waitFor({ state: 'visible', timeout: budget(world) }).catch(() => {
    throw friendly({ message: `No sign-in form at ${page.url()}.`, hint: LOGIN_HINT });
  });
  await fillLocator(page, field, email, 'Email Address');
  await fillLocator(page, page.getByRole('textbox', { name: 'Password' }), password, 'Password');
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && /\/admin\/login/.test(r.url()), { timeout: budget(world) }).catch(timeoutIsFine),
    click(world, page.getByRole('button', { name: 'Sign In' }), 'Sign In'),
  ]);
  await page.waitForLoadState('load', { timeout: budget(world) }).catch(timeoutIsFine);
  if (!/\/admin\/login/.test(page.url())) return '';
  const refusal = await eventually(world, async () => [...await notices(world), ...await fieldErrors(world)], (all) => all.length > 0, () => null, lookup(world)).catch(() => null);
  return (refusal && refusal.length) ? refusal.join(' | ') : 'the sign-in form came back';
}

/** Forget the cached session of the scenario. */
function forgetSession(world) {
  if (world.__crmSessionKey) SESSIONS.delete(world.__crmSessionKey);
  world.__crmSessionKey = null;
}

/**
 * Log in as an account of the users registry: the session of an earlier login
 * of the run is taken over when it still holds, otherwise the sign-in form is
 * used. Ends on the dashboard with the account signed in.
 */
async function logInAs(world, handle, { form = false } = {}) {
  const user = resolveUser(world, handle);
  const key = `${siteRoot(world)}|${user.email}`;
  const context = world.page.context();
  if (!form && reuseSessions(world) && SESSIONS.has(key)) {
    await context.clearCookies();
    await context.addCookies(SESSIONS.get(key));
    if ((await signedInAs(world)).toLowerCase() === user.email.toLowerCase()) {
      world.__crmSessionKey = key;
      await open(world, adminUrl(world, 'dashboard'));
      return user;
    }
    SESSIONS.delete(key);
  }
  await context.clearCookies();
  const refusal = await submitLogin(world, user);
  if (refusal) {
    throw friendly({
      message: `Could not log in as "${handle}" (${user.email}): ${refusal}`,
      hint: 'Check the email address and the password of the account in worldParameters.users, and that the build of the site made the account (ACCOUNTS_ONLY=1 .github/scripts/build-ddev-site.sh makes them again).',
    });
  }
  if (reuseSessions(world)) {
    SESSIONS.set(key, await context.cookies());
    world.__crmSessionKey = key;
  }
  return user;
}

// ---------------------------------------------------------------------------
// Forms: fields by their labels, lookups
// ---------------------------------------------------------------------------

/**
 * The open dialog (a modal form), or null: the part after the grey overlay
 * that covers the page while a dialog is open.
 */
async function openDialog(world) {
  const overlays = world.page.locator('div.fixed.inset-0.bg-opacity-50').filter({ visible: true });
  if (!(await overlays.count())) return null;
  return overlays.last().locator('xpath=following-sibling::div[1]');
}

/** The scope a form step works in: the open dialog, else the page. */
async function formScope(world) {
  return (await openDialog(world)) || world.page.locator('body');
}

/** The labels of the visible fields of a scope, for an error message. */
async function fieldLabels(scope) {
  return scope.locator('label').filter({ visible: true }).allInnerTexts().then((all) => all.map(labelText).filter(Boolean)).catch(() => []);
}

/**
 * The wrapper of a field: the nearest element holding the label (by its text,
 * without "*" and "($)") and a control. Fails with the labels it saw.
 */
async function fieldWrapper(world, label, scope) {
  const where = scope || await formScope(world);
  const wanted = labelText(label).toLowerCase();
  const handle = await eventually(world, async () => {
    const labels = where.locator('label').filter({ visible: true });
    const count = await labels.count();
    for (let i = 0; i < count; i += 1) {
      const el = labels.nth(i);
      if (labelText(await el.innerText()).toLowerCase() === wanted) return el;
    }
    return null;
  }, (found) => found && !found.error, () => null).catch(() => null);
  if (!handle) {
    throw friendly({
      message: `No field "${label}" on ${world.page.url()}. Fields: ${listed(await fieldLabels(where))}.`,
      hint: 'Name a field by its label as the form shows it, without the "*" of a required field ("Title", "Sales Owner", "Emails").',
    });
  }
  return handle.locator('xpath=ancestor::*[.//input or .//select or .//textarea][1]');
}

/**
 * Choose a value of a lookup (the "Click to add" fields: a person, an
 * organization, a sales owner, a product): open it, type, wait for the
 * answer of its search, click the item.
 */
async function chooseInLookup(world, wrapper, value) {
  const page = world.page;
  const opener = wrapper.locator('span').filter({ hasText: /^\s*Click to (add|Add)\s*$/ }).first();
  const current = wrapper.locator('span[title]').first();
  if (await opener.count()) await click(world, opener, 'Click to add');
  else await click(world, current, 'the chosen record');
  const input = wrapper.locator('input[type="text"]').filter({ visible: true }).first();
  await input.waitFor({ state: 'visible', timeout: budget(world) });
  const answer = page.waitForResponse((r) => /\/(lookup|search)/.test(r.url()) && r.url().includes(encodeURIComponent(value).replace(/%20/g, '+').slice(0, 3)), { timeout: budget(world) }).catch(timeoutIsFine);
  await fillLocator(page, input, value, 'the search of the lookup');
  await answer;
  const item = wrapper.locator('li').filter({ hasText: new RegExp(`^\\s*${escapeRegExp(value)}\\s*$`) }).filter({ visible: true }).first();
  await item.waitFor({ state: 'visible', timeout: budget(world) }).catch(async () => {
    const items = await wrapper.locator('li').filter({ visible: true }).allInnerTexts().catch(() => []);
    throw friendly({ message: `The lookup offers no "${value}". It offers: ${listed(items)}.`, hint: 'Name a record that exists, as its list shows it (a person, an organization, a product, a user).' });
  });
  await click(world, item, value);
  await world.smartSettle();
}

/**
 * Fill in a field of the form by its label: a text field, a text area, a
 * list (by the text of an option), a check box ("yes"/"no"), a date, or a
 * lookup ("Click to add").
 */
async function fillField(world, label, value, scope) {
  const wrapper = await fieldWrapper(world, label, scope);
  const select = wrapper.locator('select').filter({ visible: true }).first();
  const lookup = wrapper.locator('span').filter({ hasText: /^\s*Click to (add|Add)\s*$/ }).first();
  const checkbox = wrapper.locator('input[type="checkbox"]').first();
  const text = wrapper.locator('input[type="text"], input[type="email"], input[type="number"], input:not([type]), textarea').filter({ visible: true }).first();
  if (await lookup.count()) return chooseInLookup(world, wrapper, value);
  if (await select.count()) {
    const options = await select.locator('option').allInnerTexts();
    const match = options.find((o) => clean(o).toLowerCase() === clean(value).toLowerCase());
    // A field with a text and a list beside it (an email and its kind, Work or Home): the text, unless the value is an option.
    if (!match && await text.count()) {
      await fillLocator(world.page, text, String(value), label);
      return null;
    }
    if (!match) throw friendly({ message: `The list "${label}" has no option "${value}". Options: ${listed(options)}.`, hint: 'Name an option as the list shows it.' });
    await select.selectOption({ label: clean(match) }).catch(() => select.selectOption({ label: match }));
    return null;
  }
  if (await checkbox.count() && !(await text.count())) {
    const on = /^(yes|on|true|checked|ticked)$/i.test(clean(value));
    await setChecked(checkbox, on, { timeout: budget(world) });
    return null;
  }
  if (!(await text.count())) throw friendly({ message: `The field "${label}" has no control a step can fill in.`, hint: 'The step fills in text fields, text areas, lists, check boxes and lookups.' });
  await fillLocator(world.page, text, String(value), label);
  // A date field (a date picker) takes the typed value when it is left, as a person leaves it.
  await text.press('Tab');
  return null;
}

/** The value a field shows: the text typed, the option chosen, or the record a lookup holds. */
async function fieldValue(world, label, scope) {
  const wrapper = await fieldWrapper(world, label, scope);
  const select = wrapper.locator('select').first();
  if (await select.count()) return clean(await select.evaluate((el) => (el.selectedOptions[0] ? el.selectedOptions[0].textContent : '')));
  const text = wrapper.locator('input[type="text"], input[type="email"], textarea').filter({ visible: true }).first();
  if (await text.count()) return clean(await text.inputValue());
  // Read as it is (a read inside a wait must not wait for an element).
  return clean((await wrapper.locator('span[title]').allInnerTexts())[0]);
}

/** Press a button of the open dialog or the page by its name, waiting for the request it sends. */
async function pressAndWait(world, name, { scope, request } = {}) {
  const where = scope || await formScope(world);
  const button = where.getByRole('button', { name, exact: true }).filter({ visible: true }).first();
  if (!(await button.count())) {
    const names = await where.getByRole('button').filter({ visible: true }).allInnerTexts().catch(() => []);
    throw friendly({ message: `No button "${name}" on ${world.page.url()}. Buttons: ${listed(names)}.`, hint: 'Name the button as the form shows it ("Save Person", "Save Lead", "Save Note").' });
  }
  const sent = world.page.waitForResponse((r) => r.request().method() !== 'GET' && (!request || request.test(r.url())), { timeout: budget(world) }).catch(timeoutIsFine);
  await click(world, button, name);
  const response = await sent;
  await world.page.waitForLoadState('load', { timeout: budget(world) }).catch(timeoutIsFine);
  return response;
}

// ---------------------------------------------------------------------------
// Lists (the data grids)
// ---------------------------------------------------------------------------

/**
 * The rows of the list on the page: the outermost element around one record's
 * selection box (every list that has mass actions, the mail lists among them),
 * or a row of a list without them that has row actions.
 */
function gridRows(world) {
  const page = world.page;
  const selected = page.locator('input[name^="mass_action_select_record_"]').locator('xpath=ancestor::div[count(.//input[starts-with(@name,"mass_action_select_record_")])=1][last()]');
  const plain = page.locator('div.row').filter({ has: page.locator('.icon-edit, .icon-eye, .icon-delete') }).filter({ hasNot: page.locator('input[name^="mass_action_select_record_"]') });
  return selected.or(plain).filter({ visible: true });
}

/** Wait for a list to show its rows (the list loads them after the page): its total ("1 - 3 of 3"). */
async function gridTotal(world) {
  const total = world.page.locator('[data-pagination-total]').filter({ visible: true }).first();
  await total.waitFor({ state: 'visible', timeout: budget(world) }).catch(() => {
    throw friendly({ message: `No list on ${world.page.url()}.`, hint: 'Open a screen with a list first ("Persons", "Products", "Roles").' });
  });
  return Number(clean(await total.innerText()).replace(/[^0-9]/g, '') || 0);
}

/** The texts of the rows of the list, one string per row. */
async function gridTexts(world) {
  await gridTotal(world);
  return gridRows(world).allInnerTexts().then((all) => all.map(clean));
}

/** Search the list (its "Search" field, then Enter) and wait for the rows that answer. */
async function searchGrid(world, text) {
  await gridTotal(world);
  const field = world.page.locator('input[name="search"]').filter({ visible: true }).first();
  const answer = world.page.waitForResponse((r) => r.url().includes('pagination') && r.request().method() === 'GET', { timeout: budget(world) }).catch(timeoutIsFine);
  await fillLocator(world.page, field, text, 'Search');
  await field.press('Enter');
  await answer;
  await world.smartSettle();
}

/** The row of the list that shows a text (a cell's whole text, else a part of the row). */
async function gridRow(world, text, { required = true } = {}) {
  await gridTotal(world);
  const exact = gridRows(world).filter({ has: world.page.locator(`xpath=.//*[normalize-space(text())=${xpathString(text)}]`) });
  if (await exact.count()) return exact.first();
  const loose = gridRows(world).filter({ hasText: text });
  if (await loose.count()) return loose.first();
  if (!required) return null;
  throw friendly({ message: `The list shows no row "${text}". Rows: ${listed(await gridTexts(world))}.`, hint: 'Search the list first when it has more than one page ("I search the list for ..."), and name the row by a text it shows.' });
}

/** A text as an XPath string literal. */
function xpathString(text) {
  const s = String(text);
  if (!s.includes("'")) return `'${s}'`;
  if (!s.includes('"')) return `"${s}"`;
  return `concat('${s.replace(/'/g, "', \"'\", '")}')`;
}

/**
 * Delete a row of the list: its delete icon, then "Agree" in the
 * confirmation; waits for the answer of the site and for the row to go.
 */
async function deleteGridRow(world, text) {
  const row = await gridRow(world, text);
  const icon = row.locator('.icon-delete').first();
  if (!(await icon.count())) throw friendly({ message: `The row "${text}" has no delete action.`, hint: 'The account may not delete this kind of record (its role), or the list has no row actions.' });
  await click(world, icon, `the delete action of "${text}"`);
  const agree = world.page.getByRole('button', { name: 'Agree', exact: true }).filter({ visible: true });
  await agree.waitFor({ state: 'visible', timeout: budget(world) });
  const answer = world.page.waitForResponse((r) => r.request().method() === 'DELETE' || (r.request().method() === 'POST' && /delete|destroy/.test(r.url())), { timeout: budget(world) });
  await click(world, agree, 'Agree');
  const response = await answer;
  if (!response.ok()) {
    const body = await response.json().catch(() => ({}));
    throw friendly({ message: `The site refused to delete "${text}": ${response.status()} ${body.message || ''}`.trim(), hint: 'A record still in use (a stage with leads, a role with users) cannot be deleted.' });
  }
  await eventually(world, async () => gridRow(world, text, { required: false }), (r) => r === null, () => friendly({ message: `The row "${text}" is still in the list after it was deleted.`, hint: 'The list reloads its rows after a delete; search it again.' }));
}

// ---------------------------------------------------------------------------
// Mail
// ---------------------------------------------------------------------------

/** The mail catcher's address (`worldParameters.mailUrl`, by default the site's address on port 8026). */
function mailUrl(world) {
  const configured = world.parameters && world.parameters.mailUrl;
  if (configured) return String(configured).replace(/\/+$/, '');
  try {
    const url = new URL(siteRoot(world));
    url.port = '8026';
    return url.origin;
  } catch {
    return '';
  }
}

/** The messages of the mail catcher whose subject contains a text, sent to an address, newest first. */
async function mailsTo(world, address, subject) {
  const query = `to:"${address}" subject:"${subject}"`;
  const response = await world.page.context().request.get(`${mailUrl(world)}/api/v1/search?query=${encodeURIComponent(query)}&limit=50`, { ignoreHTTPSErrors: true, timeout: budget(world) });
  if (!response.ok()) throw new Error(`the mail catcher answered ${response.status()}`);
  const json = await response.json();
  return (json.messages || []).map((m) => ({ id: m.ID, subject: m.Subject, to: (m.To || []).map((t) => t.Address), created: Date.parse(m.Created) }));
}

module.exports = {
  budget,
  lookup,
  flowWait,
  mailWait,
  flow,
  timeoutIsFine,
  click,
  escapeRegExp,
  clean,
  labelText,
  listed,
  siteRoot,
  adminUrl,
  SCREENS,
  screenPath,
  open,
  eventually,
  resolveUser,
  LOGIN_HINT,
  notices,
  fieldErrors,
  signedInAs,
  submitLogin,
  forgetSession,
  logInAs,
  openDialog,
  formScope,
  fieldLabels,
  fieldWrapper,
  chooseInLookup,
  fillField,
  fieldValue,
  pressAndWait,
  gridRows,
  gridTotal,
  gridTexts,
  searchGrid,
  gridRow,
  xpathString,
  deleteGridRow,
  mailUrl,
  mailsTo,
  SESSIONS,
};
