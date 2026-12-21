'use strict';

// The records of the admin: their lists (search, the rows, the total, the
// row's actions: view, edit, delete), their forms (fields found by their
// labels, the lookups, saving, the errors under a field) and the notices the
// site shows after a change. The same steps work on every list and form of the
// admin: persons, organizations, products, quotes, activities, mail, roles,
// groups, users, pipelines, attributes, web forms.
//
// What a scenario makes, it removes (name it "Webship test ..."); one a
// stopped run left behind is removed first ("the ... list has no row ...").

const { Given, When, Then } = require('@cucumber/cucumber');
const {
  friendly, fillLocator, setChecked, OWN_LENGTH,
} = require('webship-js/tests/step-definitions/webship');
const {
  click,
  flow,
  lookup,
  timeoutIsFine,
  budget,
  clean,
  listed,
  adminUrl,
  screenPath,
  open,
  eventually,
  notices,
  fieldErrors,
  formScope,
  fieldWrapper,
  fillField,
  fieldValue,
  pressAndWait,
  gridRows,
  gridTotal,
  gridTexts,
  searchGrid,
  gridRow,
  deleteGridRow,
} = require('./crm-helpers');

/**
 * Search the list on the page: its "Search" field, then Enter; waits for the
 * rows that answer.
 *
 * Example #1: When I search the list for "Lina"
 * Example #2: When we search the list for "Webship test"
 * Example #3: And I search the list for "Starter Plan"
 * Example #4: When I search the list for "Sales"
 * Example #5: When I search the list for "lina.hart@example.com"
 */
When(/^(I |we )*search the list for "([^"]*)"$/, async function (pronounCase, text) {
  await searchGrid(this, text);
});

/**
 * Assert a row of the list on the page, by a text it shows (a name, an
 * address, a subject).
 *
 * Example #1: Then the list should show the row "Lina Hart"
 * Example #2: Then the list should not show the row "Webship test person"
 * Example #3: And the list should show the row "Bluefield Trading"
 * Example #4: Then the list should show the row "Starter Plan"
 * Example #5: And the list should not show the row "Webship test product"
 */
Then(/^the list should( not)* show the row "([^"]*)"$/, async function (notCase, text) {
  if (notCase) {
    await eventually(this, async () => gridRow(this, text, { required: false }), (row) => row === null,
      () => friendly({ message: `The list still shows a row "${text}" (${this.page.url()}).`, hint: 'The list reloads its rows after a change; a record of another account may show to an administrator.' }));
    return;
  }
  await eventually(this, async () => gridRow(this, text, { required: false }), (row) => row && !row.error,
    async () => friendly({ message: `The list shows no row "${text}". Rows: ${listed(await gridTexts(this).catch(() => []))}.`, hint: 'Search the list first when it has more than one page (I search the list for "..."). An account sees the records its role and its view (all, its group, its own) allow.' }));
});

/**
 * Assert the number of records the list holds, as its total shows it
 * ("1 - 3 of 3"): after a search, the records that answer it.
 *
 * Example #1: Then the list should show 3 rows
 * Example #2: Then the list should show 1 row
 * Example #3: And the list should show 0 rows
 * Example #4: Then the list should show 2 rows
 * Example #5: And the list should show 3 rows
 */
Then(/^the list should show (\d+) rows?$/, async function (count) {
  const wanted = Number(count);
  await eventually(this, () => gridTotal(this), (total) => total === wanted,
    async (total) => friendly({ message: `Expected the list to hold ${wanted} record(s), it holds ${typeof total === 'number' ? total : 'none'}. Rows: ${listed(await gridTexts(this).catch(() => []))}.`, hint: 'The total is the count after the list\'s search and filters. An account sees the records its role and its view allow.' }));
});

/**
 * Assert a text a row of the list shows (a cell: a role, an organization, an
 * amount, a status).
 *
 * Example #1: Then the row "Sam Sales" should show "Sales"
 * Example #2: Then the row "Omar Vale" should show "Cedar Works"
 * Example #3: And the row "Starter Plan" should show "WS-START"
 * Example #4: Then the row "Mina Manager" should show "manager@example.com"
 * Example #5: And the row "Sales Team" should show "The sales people."
 */
Then(/^the row "([^"]*)" should( not)* show "([^"]*)"$/, async function (rowText, notCase, expected) {
  const row = await gridRow(this, rowText);
  const cells = await row.locator(':scope > *').allInnerTexts().then((all) => all.map(clean)).catch(() => []);
  const text = clean(await row.innerText());
  const has = cells.some((c) => c === clean(expected)) || text.includes(clean(expected));
  if (notCase && has) throw friendly({ message: `The row "${rowText}" shows "${expected}": ${text}.`, hint: 'Check the record, or name another row.' });
  if (!notCase && !has) throw friendly({ message: `The row "${rowText}" does not show "${expected}". It shows: ${listed(cells)}.`, hint: 'Name a text the row shows, as the list writes it (amounts with their currency: "$147.00").' });
});

/** Click an action icon of a row and wait for the page it opens. */
async function rowAction(world, text, icon, name) {
  const row = await gridRow(world, text);
  const action = row.locator(`.${icon}`).first();
  if (!(await action.count())) throw friendly({ message: `The row "${text}" offers no "${name}" action.`, hint: 'The role of the account may not allow it, or this list has no such action.' });
  const popup = world.page.context().waitForEvent('page', { timeout: lookup(world) }).catch(timeoutIsFine);
  await Promise.all([world.page.waitForURL((url) => url.href !== world.page.url(), { timeout: budget(world) }).catch(timeoutIsFine), click(world, action, name)]);
  const opened = await popup;
  if (opened) {
    // A list that opens its records in a new tab: follow it in this one.
    const url = opened.url();
    await opened.close();
    await open(world, url);
  }
  await world.page.waitForLoadState('load', { timeout: budget(world) }).catch(timeoutIsFine);
}

/**
 * Open a row of the list: its view action (the eye), else its edit action.
 *
 * Example #1: When I open the row "Lina Hart"
 * Example #2: When we open the row "Bluefield Trading"
 * Example #3: And I open the row "Starter Plan"
 * Example #4: When I open the row "Webship test quote"
 * Example #5: When I open the row "Omar Vale"
 */
When(/^(I |we )*open the row "([^"]*)"$/, async function (pronounCase, text) {
  const row = await gridRow(this, text);
  const icon = (await row.locator('.icon-eye').count()) ? 'icon-eye' : 'icon-edit';
  await rowAction(this, text, icon, 'view');
});

/**
 * Edit a row of the list: its edit action (the pencil). A list that edits in
 * a dialog (groups, sources, types) opens it.
 *
 * Example #1: When I edit the row "Webship test person"
 * Example #2: When we edit the row "Webship test group"
 * Example #3: And I edit the row "Webship test product"
 * Example #4: When I edit the row "Webship test role"
 * Example #5: When I edit the row "Webship test pipeline"
 */
When(/^(I |we )*edit the row "([^"]*)"$/, async function (pronounCase, text) {
  await rowAction(this, text, 'icon-edit', 'edit');
});

/**
 * Delete a row of the list: its delete action, then "Agree" in the
 * confirmation; waits for the answer of the site and for the row to go.
 *
 * Example #1: When I delete the row "Webship test person"
 * Example #2: When we delete the row "Webship test organization"
 * Example #3: And I delete the row "Webship test product"
 * Example #4: When I delete the row "Webship test quote"
 * Example #5: When I delete the row "Webship test role"
 */
When(/^(I |we )*delete the row "([^"]*)"$/, async function (pronounCase, text) {
  await deleteGridRow(this, text);
});

/**
 * Assert that a row of the list offers (or does not offer) its delete action:
 * a role without the permission gets no delete icon.
 *
 * Example #1: Then the row "Cedar annual support" should not offer to be deleted
 * Example #2: Then the row "Lina Hart" should offer to be deleted
 * Example #3: And the row "Omar Vale" should not offer to be deleted
 * Example #4: Then the row "Starter Plan" should offer to be deleted
 * Example #5: And the row "Bluefield Trading" should offer to be deleted
 */
Then(/^the row "([^"]*)" should( not)* offer to be deleted$/, async function (text, notCase) {
  const row = await gridRow(this, text);
  const has = (await row.locator('.icon-delete').count()) > 0;
  if (notCase && has) throw friendly({ message: `The row "${text}" offers its delete action.`, hint: 'The role of the account allows deleting this kind of record (Settings > Roles).' });
  if (!notCase && !has) throw friendly({ message: `The row "${text}" offers no delete action.`, hint: 'The role of the account does not allow deleting this kind of record.' });
});

/**
 * Remove, before a scenario, a record an earlier stopped run left behind:
 * the screen's list is opened and searched, and every row that shows the text
 * is deleted. Nothing happens when there is none.
 *
 * Example #1: Given the "Persons" list has no row "Webship test person"
 * Example #2: Given the "Products" list has no row "Webship test product"
 * Example #3: And the "Organizations" list has no row "Webship test organization"
 * Example #4: Given the "Leads list" list has no row "Webship test lead"
 * Example #5: Given the "Roles" list has no row "Webship test role"
 */
Given(/^the "([^"]*)" list has no row "([^"]*)"$/, OWN_LENGTH, flow(async function (screen, text) {
  await open(this, adminUrl(this, screenPath(screen)));
  await searchGrid(this, text);
  for (let i = 0; i < 10; i += 1) {
    if (!(await gridRow(this, text, { required: false }))) return;
    await deleteGridRow(this, text);
    await searchGrid(this, text);
  }
}));

/**
 * Fill in the fields of the form on the page (or of the dialog open on it) by
 * their labels: text fields, text areas, lists (by the text of an option),
 * check boxes ("yes" or "no"), dates, and the lookups ("Click to add": a
 * person, an organization, a sales owner).
 *
 * Example #1: When I fill in the record form with:
 * Example #2: When we fill in the record form with:
 * Example #3: And I fill in the record form with:
 * Example #4: When I fill in the record form with:
 * Example #5: And we fill in the record form with:
 */
When(/^(I |we )*fill in the record form with:$/, OWN_LENGTH, flow(async function (pronounCase, table) {
  for (const [label, value] of table.raw()) {
    await fillField(this, label, value);
  }
}));

/**
 * Assert the value a field of the form shows: the text typed, the option
 * chosen, or the record a lookup holds.
 *
 * Example #1: Then the "Name" field should hold "Lina Hart"
 * Example #2: Then the "Sales Owner" field should hold "Ada Admin"
 * Example #3: And the "Emails" field should hold "lina.hart@example.com"
 * Example #4: Then the "SKU" field should hold "WS-START"
 * Example #5: And the "Job Title" field should hold "Buyer"
 */
Then(/^the "([^"]*)" field should hold "([^"]*)"$/, async function (label, expected) {
  const value = await eventually(this, () => fieldValue(this, label), (v) => typeof v === 'string' && clean(v) === clean(expected), (v) => friendly({
    message: `Expected the field "${label}" to hold "${expected}", it holds ${v && typeof v === 'string' ? `"${v}"` : 'nothing'}.`,
    hint: 'Open the record\'s edit form first; a list shows the option\'s text, a lookup the record\'s name.',
  }));
  return value;
});

/**
 * Save the form on the page (or the dialog open on it) with its button, by
 * the button's name, and wait for the answer of the site.
 *
 * Example #1: When I save the form with "Save Person"
 * Example #2: When we save the form with "Save Products"
 * Example #3: And I save the form with "Save Role"
 * Example #4: When I save the form with "Save Group"
 * Example #5: When I save the form with "Save Pipeline"
 */
When(/^(I |we )*save the form with "([^"]*)"$/, OWN_LENGTH, flow(async function (pronounCase, name) {
  this.__crmLastSave = await pressAndWait(this, name);
}));

/**
 * Assert the error a field of the form shows (the form checks its fields in
 * the browser before it is sent, and the site checks them again).
 *
 * Example #1: Then the "Emails" field should show the error "The Emails field is required"
 * Example #2: Then the "Name" field should show the error "The Name field is required"
 * Example #3: And the "SKU" field should show the error "The value has already been taken."
 * Example #4: Then the "Title" field should show the error "The Title field is required"
 * Example #5: And the "Code" field should show the error "The Code field is required"
 */
Then(/^the "([^"]*)" field should show the error "([^"]*)"$/, async function (label, expected) {
  const wrapper = await fieldWrapper(this, label);
  await eventually(this, async () => {
    const own = await wrapper.locator('p.text-red-600, p.text-red-500').filter({ visible: true }).allInnerTexts().catch(() => []);
    return own.map(clean);
  }, (errors) => Array.isArray(errors) && errors.some((e) => e.includes(expected)), async (errors) => friendly({
    message: `Expected the field "${label}" to show the error "${expected}", it shows ${listed(Array.isArray(errors) ? errors : [])}. Errors of the form: ${listed(await fieldErrors(this))}.`,
    hint: 'Send the form first (I save the form with "..."); the error shows under the field.',
  }));
});

/**
 * Assert a notice the site shows at the foot of the page after a change
 * ("Success: Person created successfully.", "Error: ..."), by a part of it.
 *
 * Example #1: Then I should see the notice "Person created successfully."
 * Example #2: Then we should see the notice "Lead created successfully."
 * Example #3: And I should see the notice "Activity created successfully."
 * Example #4: Then I should see the notice "Email sent successfully."
 * Example #5: And I should see the notice "Participants have another meeting at this time."
 */
Then(/^(I |we )*should see the notice "([^"]*)"$/, async function (pronounCase, expected) {
  await eventually(this, () => notices(this), (all) => Array.isArray(all) && all.some((n) => n.includes(expected)),
    (all) => friendly({ message: `Expected the notice "${expected}", found ${listed(Array.isArray(all) ? all : [])}. Errors of the form: (see the page) ${this.page.url()}.`, hint: 'A notice shows for a few seconds after a change; assert it right after the step that makes it.' }));
});

/**
 * Assert the number of rows a list has on its page: what the list shows,
 * not its total.
 *
 * Example #1: Then the list should show 3 rows on the page
 * Example #2: Then the list should show 1 row on the page
 * Example #3: And the list should show 2 rows on the page
 * Example #4: Then the list should show 0 rows on the page
 * Example #5: And the list should show 3 rows on the page
 */
Then(/^the list should show (\d+) rows? on the page$/, async function (count) {
  const wanted = Number(count);
  await gridTotal(this);
  await eventually(this, () => gridRows(this).count(), (n) => n === wanted,
    async (n) => friendly({ message: `Expected ${wanted} row(s) on the page of the list, found ${typeof n === 'number' ? n : 0}. Rows: ${listed(await gridTexts(this).catch(() => []))}.`, hint: 'A page of the list shows "Per Page" rows (10 by default).' }));
});

module.exports = { rowAction, formScope };

/**
 * Select a row of the list (its selection box), for an action on the
 * selected rows.
 *
 * Example #1: When I select the row "Webship test mail"
 * Example #2: When we select the row "Webship test person"
 * Example #3: And I select the row "Webship test product"
 * Example #4: When I select the row "Webship test lead"
 * Example #5: And I select the row "Webship test reminder"
 */
When(/^(I |we )*select the row "([^"]*)"$/, async function (pronounCase, text) {
  const row = await gridRow(this, text);
  const box = row.locator('input[name^="mass_action_select_record_"]').first();
  if (!(await box.count())) throw friendly({ message: `The row "${text}" has no selection box.`, hint: 'This list has no actions on selected rows; use the row\'s own actions.' });
  await click(this, row.locator('label[for^="mass_action_select_record_"]').first(), `the selection box of "${text}"`);
  await eventually(this, () => box.isChecked(), (on) => on === true, () => friendly({ message: `The row "${text}" did not get selected.`, hint: 'Its selection box is at the start of the row.' }));
});

/**
 * Apply an action to the selected rows of the list (the button the list shows
 * once rows are selected: "Delete", "Moved To Trash", "Moved To Inbox"),
 * confirm it ("Agree"), and wait for the answer of the site.
 *
 * Example #1: When I apply "Moved To Trash" to the selected rows
 * Example #2: When I apply "Delete" to the selected rows
 * Example #3: And we apply "Moved To Inbox" to the selected rows
 * Example #4: When I apply "Delete" to the selected rows
 * Example #5: Then I apply "Moved To Trash" to the selected rows
 */
When(/^(I |we )*apply "([^"]*)" to the selected rows$/, async function (pronounCase, action) {
  const page = this.page;
  const button = page.getByRole('button', { name: new RegExp(`^\\s*${action.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }).filter({ visible: true }).first();
  if (!(await button.count())) {
    const names = await page.getByRole('button').filter({ visible: true }).allInnerTexts().catch(() => []);
    throw friendly({ message: `The list offers no action "${action}" for the selected rows. Buttons: ${listed(names)}.`, hint: 'Select a row first (I select the row "..."); the actions show next to the count of selected rows.' });
  }
  await click(this, button, action);
  const agree = page.getByRole('button', { name: 'Agree', exact: true }).filter({ visible: true });
  await agree.waitFor({ state: 'visible', timeout: budget(this) });
  const answer = page.waitForResponse((r) => r.request().method() !== 'GET' && /mass-|mass_/.test(r.url()), { timeout: budget(this) });
  await click(this, agree, 'Agree');
  const response = await answer;
  if (!response.ok()) throw friendly({ message: `The site refused "${action}": ${response.status()}.`, hint: 'The role of the account may not allow it.' });
  await page.waitForResponse((r) => r.url().includes('pagination'), { timeout: budget(this) }).catch(timeoutIsFine);
});
