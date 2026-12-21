'use strict';

// The settings: the permissions of a role (its tree of check boxes), the
// stages of a pipeline's form, and the web forms (their public page, sent by
// a visitor, with its refusals and its thanks). Groups, users, attributes,
// sources, types and tags use the list and form steps of crm-records.
//
// A scenario that makes a role, a pipeline, a group, an attribute or a web
// form names it "Webship test ..." and removes it at its end. The accounts
// and their roles are only read.

const { When, Then } = require('@cucumber/cucumber');
const {
  friendly, fillLocator, setChecked, OWN_LENGTH,
} = require('webship-js/tests/step-definitions/webship');
const {
  click,
  flow,
  lookup,
  timeoutIsFine,
  budget,
  escapeRegExp,
  clean,
  listed,
  adminUrl,
  open,
  eventually,
  fieldErrors,
  searchGrid,
  gridRow,
} = require('./crm-helpers');
const { rowAction } = require('./crm-records.steps');

// ---------------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------------

/**
 * The check box of a permission of the role form, by its path in the tree
 * ("Leads", "Leads > Create", "Contacts > Persons > View").
 */
async function permissionBox(world, path) {
  const parts = path.split('>').map(clean).filter(Boolean);
  let scope = world.page.locator('body');
  let box = null;
  for (const part of parts) {
    const label = scope.locator('label').filter({ has: world.page.locator('div', { hasText: new RegExp(`^\\s*${escapeRegExp(part)}\\s*$`) }) }).first();
    if (!(await label.count())) {
      const seen = await scope.locator('label > div').allInnerTexts().catch(() => []);
      throw friendly({ message: `The role form has no permission "${part}"${parts.length > 1 ? ` under "${path}"` : ''}. Permissions here: ${listed(seen.slice(0, 40))}.`, hint: 'Name a permission by its path in the tree, as the form shows it: "Leads", "Leads > Create", "Contacts > Persons > View". Choose "Custom" permissions first.' });
    }
    box = label.locator('input[type="checkbox"]').first();
    scope = label.locator('xpath=..');
  }
  return box;
}

/**
 * Tick (or untick) a permission of the role form, by its path in the tree. A
 * parent ticks its children with it, as a person sees.
 *
 * Example #1: When I tick the permission "Leads" of the role form
 * Example #2: When I tick the permission "Contacts > Persons > View" of the role form
 * Example #3: And I untick the permission "Leads > Delete" of the role form
 * Example #4: When we tick the permission "Dashboard" of the role form
 * Example #5: And I tick the permission "Products > View" of the role form
 */
When(/^(I |we )*(tick|untick) the permission "([^"]*)" of the role form$/, async function (pronounCase, action, path) {
  const box = await permissionBox(this, path);
  const wanted = action === 'tick';
  // The check box is drawn over by its label: a person clicks the label.
  if ((await box.isChecked()) !== wanted) await click(this, box.locator('xpath=..'), path);
  await eventually(this, () => box.isChecked(), (on) => on === wanted, () => friendly({ message: `The permission "${path}" did not ${action}.`, hint: 'Its label is the check box; "All" permissions hide the tree.' }));
});

/**
 * Assert a permission of the role form is ticked (or not), by its path.
 *
 * Example #1: Then the permission "Leads" of the role form should be ticked
 * Example #2: Then the permission "Leads > Delete" of the role form should not be ticked
 * Example #3: And the permission "Contacts > Persons > View" of the role form should be ticked
 * Example #4: Then the permission "Settings" of the role form should not be ticked
 * Example #5: And the permission "Dashboard" of the role form should be ticked
 */
Then(/^the permission "([^"]*)" of the role form should( not)* be ticked$/, async function (path, notCase) {
  const box = await permissionBox(this, path);
  const on = await box.isChecked();
  if (on === Boolean(notCase)) throw friendly({ message: `The permission "${path}" is ${on ? '' : 'not '}ticked.`, hint: 'Open the role\'s edit form first (I edit the row "..."); a parent ticks its children with it.' });
});

// ---------------------------------------------------------------------------
// Pipelines
// ---------------------------------------------------------------------------

/** The stage blocks of the pipeline form: [{ name, probability }]. */
async function formStages(world) {
  return world.page.locator('input[name^="stages["][name$="[name]"]').evaluateAll((els) => els.map((el) => {
    const block = el.closest('div').parentElement;
    const p = block ? block.querySelector('input[name$="[probability]"]') : null;
    return { name: el.value.trim(), probability: p ? p.value : '' };
  }));
}

/**
 * Add a stage to the pipeline form (a new pipeline or a pipeline's edit
 * form): the stage the form keeps empty for it ("Newly Added"), or a new one
 * from "Add Stage", with its name and probability.
 *
 * Example #1: When I add the stage "Qualified" with the probability "40" to the pipeline form
 * Example #2: When we add the stage "Demo booked" with the probability "60" to the pipeline form
 * Example #3: And I add the stage "Proposal" with the probability "70" to the pipeline form
 * Example #4: When I add the stage "Contract sent" with the probability "90" to the pipeline form
 * Example #5: And I add the stage "Discovery" with the probability "20" to the pipeline form
 */
When(/^(I |we )*add the stage "([^"]*)" with the probability "(\d+)" to the pipeline form$/, async function (pronounCase, name, probability) {
  const page = this.page;
  const names = page.locator('input[name^="stages["][name$="[name]"]');
  let empty = -1;
  const values = await names.evaluateAll((els) => els.map((el) => el.value.trim()));
  empty = values.indexOf('');
  if (empty < 0) {
    const before = values.length;
    await click(this, page.getByRole('button', { name: 'Add Stage' }), 'Add Stage');
    await eventually(this, () => names.count(), (n) => n > before, () => friendly({ message: 'The pipeline form did not add a stage.', hint: 'The "Add Stage" button adds an empty stage before the won and the lost stages.' }));
    empty = (await names.evaluateAll((els) => els.map((el) => el.value.trim()))).indexOf('');
  }
  const field = names.nth(empty);
  await fillLocator(this.page, field, name, 'the name of the new stage');
  const block = field.locator('xpath=ancestor::div[2]');
  await fillLocator(this.page, block.locator('input[name$="[probability]"]'), String(probability), 'the probability of the new stage');
});

/**
 * Assert the stages of the pipeline form, in their order (a list separated by
 * commas).
 *
 * Example #1: Then the pipeline form should list the stages "New, Qualified, Won, Lost"
 * Example #2: Then the pipeline form should list the stages "New, Follow Up, Prospect, Negotiation, Won, Lost"
 * Example #3: And the pipeline form should list the stages "New, Demo booked, Won, Lost"
 * Example #4: Then the pipeline form should list the stages "New, Proposal, Won, Lost"
 * Example #5: And the pipeline form should list the stages "New, Discovery, Proposal, Won, Lost"
 */
Then(/^the pipeline form should list the stages "([^"]*)"$/, async function (list) {
  const wanted = list.split(',').map(clean).filter(Boolean);
  await eventually(this, async () => (await formStages(this)).map((s) => s.name), (names) => Array.isArray(names) && names.join('|') === wanted.join('|'),
    (names) => friendly({ message: `Expected the pipeline form to list the stages ${listed(wanted)} in that order, it lists ${listed(Array.isArray(names) ? names.map((n) => n || '(a stage with no name)') : [])}.`, hint: 'Open a pipeline\'s edit form, or the new-pipeline form, first.' }));
});

// ---------------------------------------------------------------------------
// Web forms
// ---------------------------------------------------------------------------

/**
 * Open the public page of a web form, as a visitor of the site would: the
 * web forms list, the form's edit page, its "Preview" link (the address a
 * site embeds).
 *
 * Example #1: When I open the public page of the web form "Webship test form"
 * Example #2: When we open the public page of the web form "Webship test contact form"
 * Example #3: And I open the public page of the web form "Webship test form"
 * Example #4: When I open the public page of the web form "Webship test signup"
 * Example #5: Given I open the public page of the web form "Webship test form"
 */
When(/^(I |we )*open the public page of the web form "([^"]*)"$/, OWN_LENGTH, flow(async function (pronounCase, title) {
  await open(this, adminUrl(this, 'settings/web-forms'));
  await searchGrid(this, title);
  await gridRow(this, title);
  await rowAction(this, title, 'icon-edit', 'edit');
  const preview = this.page.getByRole('link', { name: 'Preview' });
  await preview.waitFor({ state: 'attached', timeout: budget(this) }).catch(() => {
    throw friendly({ message: `The web form "${title}" has no "Preview" link (${this.page.url()}).`, hint: 'The edit page of a web form carries its "Preview" link and its "Embed" code.' });
  });
  const href = await preview.getAttribute('href');
  await open(this, href);
  await this.page.getByRole('heading', { level: 1, name: title }).waitFor({ state: 'visible', timeout: budget(this) }).catch(() => {
    throw friendly({ message: `The public page of the web form does not show its title "${title}" (${this.page.url()}).`, hint: 'The public page shows the form\'s title as its heading.' });
  });
}));

/**
 * Send the web form of the public page (its submit button, by its label) and
 * wait for the answer of the site, or for the errors the form shows.
 *
 * Example #1: When I send the web form with "Send"
 * Example #2: When we send the web form with "Send"
 * Example #3: And I send the web form with "Submit"
 * Example #4: When I send the web form with "Send"
 * Example #5: Then I send the web form with "Send"
 */
When(/^(I |we )*send the web form with "([^"]*)"$/, async function (pronounCase, label) {
  const button = this.page.getByRole('button', { name: label, exact: true });
  if (!(await button.count())) {
    const names = await this.page.getByRole('button').allInnerTexts().catch(() => []);
    throw friendly({ message: `The web form has no "${label}" button. Buttons: ${listed(names)}.`, hint: 'Name the button by the "Submit Button Label" of the web form.' });
  }
  const answer = this.page.waitForResponse((r) => r.request().method() === 'POST' && /\/web-forms\/forms\//.test(r.url()), { timeout: lookup(this) }).catch(timeoutIsFine);
  await click(this, button, label);
  const response = await answer;
  this.__crmWebForm = response ? { status: response.status(), body: await response.json().catch(() => ({})) } : null;
  if (!response) {
    await eventually(this, () => fieldErrors(this), (e) => Array.isArray(e) && e.length > 0, () => friendly({ message: 'The web form was neither sent nor refused.', hint: 'Check the button\'s label.' }));
  }
});

/**
 * Assert the message the public page shows after the web form was taken
 * (the "Submit Success Action" of the form).
 *
 * Example #1: Then the web form should answer "Thank you."
 * Example #2: Then the web form should answer "Thank you, we will call you back."
 * Example #3: And the web form should answer "Thank you."
 * Example #4: Then the web form should answer "We got your message."
 * Example #5: And the web form should answer "Thank you"
 */
Then(/^the web form should answer "([^"]*)"$/, async function (expected) {
  const sent = this.__crmWebForm;
  if (!sent) throw friendly({ message: `The web form was not sent: ${listed(await fieldErrors(this))}.`, hint: 'Fill in its required fields first (I fill in the record form with: ...).' });
  if (sent.status >= 400) throw friendly({ message: `The site refused the web form: ${sent.status} ${sent.body.message || ''}`.trim(), hint: 'Check the values: an email address, a valid phone number.' });
  await eventually(this, async () => clean(await this.page.locator('body').innerText()), (t) => typeof t === 'string' && t.includes(expected),
    () => friendly({ message: `The public page does not show "${expected}" after the web form was sent (the site answered "${sent.body.message || ''}").`, hint: 'The message is the "Submit Success Action" text of the web form.' }));
});
