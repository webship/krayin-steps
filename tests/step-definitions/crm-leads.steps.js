'use strict';

// Leads: the new-lead form, the pipeline board (its stages, their cards and
// counts, moving a card to another stage, won and lost with their details),
// the lead's page (its stage bar, "About Lead"), the activities of a lead or a
// person (a note, a call, a meeting, a lunch; done; deleted), the mail sent
// from a lead (it reaches the local mail catcher), and quotes.
//
// The board loads its cards after the page (`/admin/leads/get`); a card moved
// to another stage is saved at once (`/admin/leads/stage/edit/<id>`), and one
// moved to the won or the lost stage asks for its details first ("Need More
// Details"). Each step waits for those answers, never on the clock.

const { When, Then } = require('@cucumber/cucumber');
const {
  friendly, fillLocator, setChecked, OWN_LENGTH,
} = require('webship-js/tests/step-definitions/webship');
const {
  click,
  flow,
  mailWait,
  lookup,
  timeoutIsFine,
  budget,
  escapeRegExp,
  clean,
  listed,
  adminUrl,
  open,
  eventually,
  notices,
  fieldErrors,
  openDialog,
  fieldWrapper,
  fillField,
  chooseInLookup,
  pressAndWait,
  mailsTo,
} = require('./crm-helpers');

// ---------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------

/** The card of a lead on the board, by its title. */
function boardCard(world, title) {
  return world.page.locator('a[data-draggable="true"]').filter({ has: world.page.locator('p', { hasText: new RegExp(`^\\s*${escapeRegExp(title)}\\s*$`) }) });
}

/** The column of a stage on the board, by its name. */
function stageColumn(world, stage) {
  return world.page.locator('span', { hasText: new RegExp(`^\\s*${escapeRegExp(stage)} \\(\\d+\\)\\s*$`) }).locator('xpath=ancestor::div[3]');
}

/** The stages of the board as they show: [{ name, count }]. */
async function boardStages(world) {
  return world.page.locator('span').filter({ hasText: /^\s*.+ \(\d+\)\s*$/ }).allInnerTexts().then((all) => all.map(clean).map((t) => {
    const m = t.match(/^(.*) \((\d+)\)$/);
    return m ? { name: m[1], count: Number(m[2]) } : null;
  }).filter(Boolean)).catch(() => []);
}

/** Wait for the board to show its stages (its cards load after the page). */
async function boardReady(world) {
  if (!/\/admin\/leads(\?|$)/.test(world.page.url()) || /view_type=table/.test(world.page.url())) {
    await open(world, adminUrl(world, 'leads'));
  }
  await eventually(world, () => boardStages(world), (s) => Array.isArray(s) && s.length > 0,
    () => friendly({ message: `No pipeline board on ${world.page.url()}.`, hint: 'The board is the "Leads" screen; the role of the account needs the leads permission.' }));
}

/** The titles of the cards of a stage. */
async function stageCards(world, stage) {
  return stageColumn(world, stage).locator('a[data-draggable="true"] p').allInnerTexts().then((all) => all.map(clean)).catch(() => []);
}

/** Fail with the stages the board has when one is missing. */
async function requireStage(world, stage) {
  const stages = await boardStages(world);
  if (!stages.some((s) => s.name === stage)) {
    throw friendly({ message: `The board has no stage "${stage}". Stages: ${listed(stages.map((s) => s.name))}.`, hint: 'Name a stage as the board shows it ("New", "Follow Up", "Prospect", "Negotiation", "Won", "Lost"); switch the board to another pipeline first if it is one of its stages.' });
  }
}

/** Fill in and send the new-lead form (the two steps below). */
async function createLead(world, title, person, table) {
  const page = world.page;
  await open(world, adminUrl(world, 'leads/create'));
  await fillField(world, 'Title', title);
  const given = new Map((table ? table.raw() : []).map(([k, v]) => [clean(k), v]));
  for (const select of ['Source', 'Type']) {
    if (!given.has(select)) {
      const first = await page.locator(`#${select === 'Source' ? 'lead_source_id' : 'lead_type_id'} option`).first().innerText();
      await fillField(world, select, clean(first));
    }
  }
  for (const [label, value] of given) await fillField(world, label, value);
  await chooseInLookup(world, page.locator('#contact-person label', { hasText: /^\s*Name/ }).locator('xpath=..'), person);
  // The form starts with an empty product row, which it would refuse: a lead's products are optional.
  const rows = page.locator('#products tbody tr');
  const emptyRows = await rows.count();
  for (let removed = 0; removed < emptyRows; removed += 1) {
    const before = await rows.count();
    await click(world, rows.first().locator('td').last().locator('i').first(), 'the remove icon of the empty product row');
    await eventually(world, () => rows.count(), (n) => n < before, () => friendly({ message: 'The empty product row of the form did not go.', hint: 'The last cell of a product row holds its remove icon.' }));
  }
  await pressAndWait(world, 'Save', { request: /\/leads\/create/ });
  await page.waitForURL((url) => !/\/leads\/create/.test(url.pathname), { timeout: budget(world) }).catch(timeoutIsFine);
  if (/\/leads\/create/.test(page.url())) {
    throw friendly({ message: `The site did not take the lead "${title}". Errors: ${listed(await fieldErrors(world))}; notices: ${listed(await notices(world))}.`, hint: 'A lead needs a title, a source, a type and a contact person (with an email address and a valid phone number).' });
  }
}

/**
 * Create a lead with the new-lead form: its title, its contact person (an
 * existing person, chosen in the lookup), the first source and type, and no
 * product row. Waits for the board, where the site goes after.
 *
 * Example #1: When I create the lead "Webship test lead" for the person "Lina Hart"
 * Example #2: When we create the lead "Webship test deal" for the person "Omar Vale"
 * Example #3: And I create the lead "Webship test lead" for the person "Maya Stone"
 * Example #4: Given I create the lead "Webship test lead" for the person "Lina Hart"
 * Example #5: When I create the lead "Webship test renewal" for the person "Omar Vale"
 */
When(/^(I |we )*create the lead "([^"]*)" for the person "([^"]*)"$/, OWN_LENGTH, flow(async function (pronounCase, title, person) {
  await createLead(this, title, person, null);
}));

/**
 * Create a lead as above, with more fields of the new-lead form from a table
 * of labels and values (`| Estimated Lead Value | 1200 |`, `| Sales Owner |
 * Sam Sales |`, `| Source | Web |`, `| Description | ... |`).
 *
 * Example #1: When I create the lead "Webship test lead" for the person "Lina Hart" with:
 * Example #2: When we create the lead "Webship test deal" for the person "Omar Vale" with:
 * Example #3: And I create the lead "Webship test lead" for the person "Maya Stone" with:
 * Example #4: Given I create the lead "Webship test lead" for the person "Lina Hart" with:
 * Example #5: When I create the lead "Webship test renewal" for the person "Omar Vale" with:
 */
When(/^(I |we )*create the lead "([^"]*)" for the person "([^"]*)" with:$/, OWN_LENGTH, flow(async function (pronounCase, title, person, table) {
  await createLead(this, title, person, table);
}));

/**
 * Assert that a stage of the board holds (or does not hold) a lead, by its
 * title.
 *
 * Example #1: Then the "New" stage should hold the lead "Bluefield website refresh"
 * Example #2: Then the "Follow Up" stage should hold the lead "Webship test lead"
 * Example #3: And the "New" stage should not hold the lead "Webship test lead"
 * Example #4: Then the "Won" stage should hold the lead "Webship test lead"
 * Example #5: And the "Lost" stage should not hold the lead "Webship test lead"
 */
Then(/^the "([^"]*)" stage should( not)* hold the lead "([^"]*)"$/, async function (stage, notCase, title) {
  await boardReady(this);
  await requireStage(this, stage);
  await eventually(this, () => stageCards(this, stage), (cards) => Array.isArray(cards) && (notCase ? !cards.includes(title) : cards.includes(title)),
    async (cards) => friendly({
      message: `Expected the "${stage}" stage ${notCase ? 'not ' : ''}to hold the lead "${title}". It holds ${listed(Array.isArray(cards) ? cards : [])}.`,
      hint: `Other stages: ${(await boardStages(this)).map((s) => `${s.name} (${s.count})`).join(', ')}. A stage shows the first 10 cards; search the board (I search the board for "...") when it has more.`,
    }));
});

/**
 * Assert the count a stage of the board shows ("Follow Up (2)").
 *
 * Example #1: Then the "New" stage should hold 1 lead
 * Example #2: Then the "Follow Up" stage should hold 1 lead
 * Example #3: And the "Won" stage should hold 0 leads
 * Example #4: Then the "Prospect" stage should hold 1 lead
 * Example #5: And the "Lost" stage should hold 0 leads
 */
Then(/^the "([^"]*)" stage should hold (\d+) leads?$/, async function (stage, count) {
  await boardReady(this);
  await requireStage(this, stage);
  const wanted = Number(count);
  await eventually(this, async () => (await boardStages(this)).find((s) => s.name === stage), (s) => s && s.count === wanted,
    (s) => friendly({ message: `Expected the "${stage}" stage to hold ${wanted} lead(s), it shows ${s && typeof s.count === 'number' ? s.count : 'no count'}.`, hint: 'The count is the one in the stage\'s header; the account sees the leads its role and its view allow.' }));
});

/**
 * Search the board by the title of a lead ("Search by Title", then Enter) and
 * wait for the cards that answer.
 *
 * Example #1: When I search the board for "Webship test"
 * Example #2: When we search the board for "Bluefield"
 * Example #3: And I search the board for "Cedar annual support"
 * Example #4: When I search the board for "Stone"
 * Example #5: When I search the board for "Webship test lead"
 */
When(/^(I |we )*search the board for "([^"]*)"$/, async function (pronounCase, text) {
  await boardReady(this);
  const field = this.page.getByRole('textbox', { name: 'Search by Title' });
  const answer = this.page.waitForResponse((r) => /\/admin\/leads\/get/.test(r.url()), { timeout: budget(this) }).catch(timeoutIsFine);
  await fillLocator(this.page, field, text, 'Search by Title');
  await field.press('Enter');
  await answer;
});

/**
 * Switch the board to another pipeline (the pipeline menu of the board).
 *
 * Example #1: When I switch the board to the pipeline "Webship test pipeline"
 * Example #2: When we switch the board to the pipeline "Default Pipeline"
 * Example #3: And I switch the board to the pipeline "Webship test pipeline"
 * Example #4: When I switch the board to the pipeline "Default Pipeline"
 * Example #5: Then I switch the board to the pipeline "Webship test pipeline"
 */
When(/^(I |we )*switch the board to the pipeline "([^"]*)"$/, async function (pronounCase, name) {
  await boardReady(this);
  const menu = this.page.locator('button').filter({ hasText: /Pipeline|\S/ }).filter({ has: this.page.locator('.icon-down-arrow') }).first();
  await click(this, menu, 'the pipeline menu');
  const item = this.page.locator('a, li, span').filter({ hasText: new RegExp(`^\\s*${escapeRegExp(name)}\\s*$`) }).filter({ visible: true }).first();
  if (!(await item.count())) {
    const items = await this.page.locator('ul:visible li, ul:visible a').allInnerTexts().catch(() => []);
    throw friendly({ message: `The board offers no pipeline "${name}". It offers: ${listed(items)}.`, hint: 'Name a pipeline as Settings > Pipelines lists it.' });
  }
  const answer = this.page.waitForResponse((r) => /\/admin\/leads\/get/.test(r.url()), { timeout: budget(this) }).catch(timeoutIsFine);
  await click(this, item, name);
  await answer;
  await boardReady(this);
});

/**
 * Assert the pipeline the board shows (the name on its pipeline menu).
 *
 * Example #1: Then the board should show the pipeline "Default Pipeline"
 * Example #2: Then the board should show the pipeline "Webship test pipeline"
 * Example #3: And the board should show the pipeline "Default Pipeline"
 * Example #4: Then the board should show the pipeline "Webship test pipeline"
 * Example #5: And the board should show the pipeline "Default Pipeline"
 */
Then(/^the board should show the pipeline "([^"]*)"$/, async function (name) {
  await boardReady(this);
  await eventually(this, async () => clean((await this.page.locator('button').filter({ has: this.page.locator('.icon-down-arrow') }).allInnerTexts())[0]), (t) => t === name,
    (t) => friendly({ message: `Expected the board to show the pipeline "${name}", it shows ${t && typeof t === 'string' ? `"${t}"` : 'none'}.`, hint: 'Switch the board first (I switch the board to the pipeline "...").' }));
});

/** Move a card to a stage of the board, as a person drags it; returns the answer of the site. */
async function dragCard(world, title, stage) {
  await boardReady(world);
  await requireStage(world, stage);
  const card = boardCard(world, title).first();
  if (!(await card.count())) {
    const all = await world.page.locator('a[data-draggable="true"] p').allInnerTexts().catch(() => []);
    throw friendly({ message: `The board has no lead "${title}". Leads: ${listed(all)}.`, hint: 'Search the board first when a stage has more than 10 leads.' });
  }
  const list = stageColumn(world, stage).locator('xpath=./div[2]');
  await list.scrollIntoViewIfNeeded();
  const box = await list.boundingBox();
  // Dropped at the foot of the stage's list: past its last card, or past the empty list's picture.
  const saved = world.page.waitForResponse((r) => /\/admin\/leads\/stage\/edit\//.test(r.url()), { timeout: lookup(world) }).catch(timeoutIsFine);
  await card.dragTo(list, { targetPosition: { x: box.width / 2, y: box.height - 8 } });
  return saved;
}

/** The "Need More Details" dialog of a won or lost stage, or null. */
async function detailsDialog(world) {
  const heading = world.page.getByRole('heading', { name: 'Need More Details' }).filter({ visible: true });
  // The dialog shows only for a won or a lost stage.
  const shown = await heading.first().waitFor({ state: 'visible', timeout: lookup(world) }).then(() => true, timeoutIsFine);
  return shown ? heading.first().locator('xpath=ancestor::form[1]') : null;
}

/** Fill in and save the "Need More Details" dialog: the won value or the lost reason. */
async function saveDetails(world, dialog, { value, reason }) {
  if (value !== undefined) await fillLocator(world.page, dialog.locator('input[name="lead_value"]'), String(value), 'the won value');
  if (reason !== undefined) await fillLocator(world.page, dialog.locator('textarea[name="lost_reason"], input[name="lost_reason"]').first(), reason, 'the lost reason');
  const saved = world.page.waitForResponse((r) => /\/admin\/leads\/stage\/edit\//.test(r.url()) && r.request().method() === 'PUT', { timeout: budget(world) });
  await click(world, dialog.getByRole('button', { name: 'Save' }), 'Save');
  const response = await saved;
  if (!response.ok()) throw friendly({ message: `The site refused the stage of the lead: ${response.status()}.`, hint: 'The won value is a number; the closing date a date.' });
}

/**
 * Move a lead to another stage of the board, as a person drags its card.
 * The site saves the move at once. A move to the won or the lost stage asks
 * for details: use the steps with the won value or the lost reason for those.
 *
 * Example #1: When I move the lead "Webship test lead" to the "Follow Up" stage
 * Example #2: When we move the lead "Webship test lead" to the "Prospect" stage
 * Example #3: And I move the lead "Webship test lead" to the "Negotiation" stage
 * Example #4: When I move the lead "Webship test lead" to the "New" stage
 * Example #5: Then I move the lead "Webship test lead" to the "Follow Up" stage
 */
When(/^(I |we )*move the lead "([^"]*)" to the "([^"]*)" stage$/, OWN_LENGTH, flow(async function (pronounCase, title, stage) {
  const response = await dragCard(this, title, stage);
  if (await detailsDialog(this)) {
    throw friendly({ message: `The "${stage}" stage asks for details before it takes the lead.`, hint: `Use "I move the lead "${title}" to the "${stage}" stage with the won value "..."" (or "... with the reason "..."" for a lost stage).` });
  }
  if (!response || !response.ok()) {
    throw friendly({ message: `The lead "${title}" did not move to the "${stage}" stage${response ? ` (the site answered ${response.status()})` : ' (the site was sent nothing)'}.`, hint: 'The card is dragged onto the stage\'s list; a role without the leads edit permission cannot move it.' });
  }
  await eventually(this, () => stageCards(this, stage), (cards) => Array.isArray(cards) && cards.includes(title), () => friendly({ message: `The board does not show the lead "${title}" in the "${stage}" stage after the move.`, hint: 'Reload the board (I open the "Leads" screen).' }));
}));

/**
 * Move a lead to the won stage (with the value it was won at) or to the lost
 * stage (with the reason), as a person drags its card; the site asks for the
 * details in a dialog, the step fills it in and saves.
 *
 * Example #1: When I move the lead "Webship test lead" to the "Won" stage with the won value "1500"
 * Example #2: When I move the lead "Webship test lead" to the "Lost" stage with the reason "Chose another offer"
 * Example #3: And we move the lead "Webship test lead" to the "Won" stage with the won value "900"
 * Example #4: When I move the lead "Webship test lead" to the "Lost" stage with the reason "No budget this year"
 * Example #5: Then I move the lead "Webship test lead" to the "Won" stage with the won value "1200.50"
 */
When(/^(I |we )*move the lead "([^"]*)" to the "([^"]*)" stage with the (won value|reason) "([^"]*)"$/, OWN_LENGTH, flow(async function (pronounCase, title, stage, kind, detail) {
  await dragCard(this, title, stage);
  const dialog = await detailsDialog(this);
  if (!dialog) throw friendly({ message: `The "${stage}" stage asked for no details.`, hint: 'Only the won and the lost stages of a pipeline ask for a won value or a lost reason; move to another stage with "I move the lead ... to the ... stage".' });
  await saveDetails(this, dialog, kind === 'won value' ? { value: detail } : { reason: detail });
  await eventually(this, () => stageCards(this, stage), (cards) => Array.isArray(cards) && cards.includes(title), () => friendly({ message: `The board does not show the lead "${title}" in the "${stage}" stage after the move.`, hint: 'Reload the board (I open the "Leads" screen).' }));
}));

/**
 * Open the page of a lead from the board, by its title.
 *
 * Example #1: When I open the lead "Bluefield website refresh"
 * Example #2: When we open the lead "Webship test lead"
 * Example #3: And I open the lead "Cedar annual support"
 * Example #4: When I open the lead "Stone consulting"
 * Example #5: Given I open the lead "Webship test lead"
 */
When(/^(I |we )*open the lead "([^"]*)"$/, async function (pronounCase, title) {
  await boardReady(this);
  const card = boardCard(this, title).first();
  await card.waitFor({ state: 'attached', timeout: budget(this) }).catch(async () => {
    const all = await this.page.locator('a[data-draggable="true"] p').allInnerTexts().catch(() => []);
    throw friendly({ message: `The board has no lead "${title}". Leads: ${listed(all)}.`, hint: 'Search the board first when a stage has more than 10 leads (I search the board for "...").' });
  });
  await open(this, await card.getAttribute('href'));
  await this.page.getByRole('heading', { level: 1, name: title }).waitFor({ state: 'visible', timeout: budget(this) });
});

/**
 * The stage bar of a lead's page: its stages (the ones reached are green), and
 * its last part "Won/Lost", green for a won lead and red for a lost one (a lost
 * lead's whole bar turns red).
 */
async function stageBar(world) {
  return world.page.evaluate(() => {
    const stages = [...document.querySelectorAll('.stage')].map((el) => ({ name: el.textContent.replace(/\s+/g, ' ').trim(), done: /bg-green-500|bg-red-500/.test(el.className) }));
    const label = [...document.querySelectorAll('span')].find((s) => s.textContent.trim() === 'Won/Lost');
    const part = label ? label.parentElement : null;
    const closed = part ? (/bg-green-500/.test(part.className) ? 'Won' : /bg-red-500/.test(part.className) ? 'Lost' : '') : '';
    return { stages, closed };
  });
}

/** The current stage of the lead's page: won or lost, else the last stage reached. */
async function currentStage(world) {
  const bar = await stageBar(world);
  if (bar.closed) return bar.closed;
  const reached = bar.stages.filter((s) => s.done);
  return reached.length ? reached[reached.length - 1].name : '';
}

/**
 * Assert the stage of the lead whose page is open, as its stage bar shows it
 * (won and lost show on its last part).
 *
 * Example #1: Then the lead should be in the "New" stage
 * Example #2: Then the lead should be in the "Prospect" stage
 * Example #3: And the lead should be in the "Won" stage
 * Example #4: Then the lead should be in the "Lost" stage
 * Example #5: And the lead should be in the "Negotiation" stage
 */
Then(/^the lead should be in the "([^"]*)" stage$/, async function (stage) {
  await eventually(this, () => currentStage(this), (s) => s === stage,
    async (s) => friendly({ message: `Expected the lead to be in the "${stage}" stage, it is in ${s && typeof s === 'string' ? `"${s}"` : 'no stage'}.`, hint: `The stage bar of the lead's page: ${listed((await stageBar(this).catch(() => ({ stages: [] }))).stages.map((x) => x.name))} and Won/Lost. Open the lead first (I open the lead "...").` }));
});

/**
 * Move the lead whose page is open to another stage with its stage bar
 * (click the stage); the site saves it at once.
 *
 * Example #1: When I change the stage of the lead to "Follow Up"
 * Example #2: When we change the stage of the lead to "Negotiation"
 * Example #3: And I change the stage of the lead to "Prospect"
 * Example #4: When I change the stage of the lead to "New"
 * Example #5: Then I change the stage of the lead to "Follow Up"
 */
When(/^(I |we )*change the stage of the lead to "([^"]*)"$/, async function (pronounCase, stage) {
  const target = this.page.locator('.stage').filter({ hasText: new RegExp(`^\\s*${escapeRegExp(stage)}\\s*$`) }).first();
  if (!(await target.count())) {
    throw friendly({ message: `The stage bar has no stage "${stage}". Stages: ${listed((await stageBar(this)).stages.map((s) => s.name))}.`, hint: 'Won and lost are under the bar\'s last part: use "I mark the lead as won ..." or "... as lost ...".' });
  }
  const saved = this.page.waitForResponse((r) => /\/admin\/leads\/stage\/edit\//.test(r.url()), { timeout: budget(this) });
  await click(this, target, stage);
  const response = await saved;
  if (!response.ok()) throw friendly({ message: `The site refused the stage "${stage}": ${response.status()}.`, hint: 'The role of the account needs the leads edit permission.' });
  await eventually(this, () => currentStage(this), (s) => s === stage, () => friendly({ message: `The stage bar does not show "${stage}" after the change.`, hint: 'Reload the lead\'s page.' }));
});

/**
 * Close the lead whose page is open as won (with its value) or as lost (with
 * the reason): the "Won/Lost" part of its stage bar, then the dialog.
 *
 * Example #1: When I mark the lead as won with the value "1500"
 * Example #2: When I mark the lead as lost with the reason "Chose another offer"
 * Example #3: And we mark the lead as won with the value "800"
 * Example #4: When I mark the lead as lost with the reason "No budget this year"
 * Example #5: Then I mark the lead as won with the value "2400.75"
 */
When(/^(I |we )*mark the lead as (won|lost) with the (value|reason) "([^"]*)"$/, async function (pronounCase, outcome, kind, detail) {
  const menu = this.page.locator('span').filter({ hasText: /^\s*(Won\/Lost|Won|Lost)\s*$/ }).first();
  await click(this, menu, 'Won/Lost');
  const item = this.page.locator('li').filter({ hasText: new RegExp(`^\\s*${outcome === 'won' ? 'Won' : 'Lost'}\\s*$`) }).filter({ visible: true }).first();
  await item.waitFor({ state: 'visible', timeout: budget(this) });
  await click(this, item, outcome === 'won' ? 'Won' : 'Lost');
  const dialog = await detailsDialog(this);
  if (!dialog) throw friendly({ message: 'The lead asked for no details after "Won/Lost".', hint: 'The "Won/Lost" part of the stage bar opens a dialog with the won value or the lost reason.' });
  await saveDetails(this, dialog, kind === 'value' ? { value: detail } : { reason: detail });
  const wanted = outcome === 'won' ? 'Won' : 'Lost';
  await eventually(this, () => currentStage(this), (s) => s === wanted, () => friendly({ message: `The stage bar does not show "${wanted}" after the change.`, hint: 'Reload the lead\'s page.' }));
});

/**
 * Assert a detail of the "About Lead" part of the lead's page (or the "About
 * Persons" part), by its name: the value, the source, the type, the sales
 * owner, the expected close date.
 *
 * Example #1: Then the lead should show "Sales Owner" as "Ada Admin"
 * Example #2: Then the lead should show "Estimated Lead Value" as "$5,000.00"
 * Example #3: And the lead should show "Source" as "Email"
 * Example #4: Then the lead should show "Type" as "New Business"
 * Example #5: And the lead should show "Estimated Lead Value" as "$1,500.00"
 */
Then(/^the lead should show "([^"]*)" as "([^"]*)"$/, async function (name, expected) {
  const read = () => this.page.evaluate((label) => {
    const heads = [...document.querySelectorAll('div')].filter((d) => d.children.length === 0 && d.textContent.replace(/\s+/g, ' ').trim() === label);
    for (const head of heads) {
      const value = head.nextElementSibling;
      if (value) return value.textContent.replace(/\s+/g, ' ').trim();
    }
    return null;
  }, name);
  await eventually(this, read, (v) => typeof v === 'string' && v === expected, (v) => friendly({
    message: `Expected the lead to show "${name}" as "${expected}", it shows ${typeof v === 'string' ? `"${v}"` : 'no such detail'}.`,
    hint: 'Name a detail of "About Lead" as the page writes it ("Estimated Lead Value", "Source", "Type", "Sales Owner", "Expected Close Date"); amounts carry their currency.',
  }));
});

// ---------------------------------------------------------------------------
// Activities (the page of a lead or a person)
// ---------------------------------------------------------------------------

/** Open an action of the record's page (Mail, File, Note, Activity) and return its dialog. */
async function openRecordAction(world, name) {
  const button = world.page.getByRole('button', { name: new RegExp(`^\\W*${escapeRegExp(name)}$`) }).filter({ visible: true }).first();
  if (!(await button.count())) throw friendly({ message: `The page offers no "${name}" action (${world.page.url()}).`, hint: 'Open a lead or a person first (I open the lead "..."); the role of the account needs the activities or mail permission.' });
  await click(world, button, name);
  const dialog = await eventually(world, () => openDialog(world), (d) => d && !d.error, () => friendly({ message: `The "${name}" action opened no dialog.`, hint: 'The dialog has a heading ("Add Note", "Add Activity - Call", "Compose Mail").' }));
  return dialog;
}

/** Send the dialog with its button and wait for the answer of the site; returns its JSON. */
async function sendDialog(world, dialog, button, request) {
  const sent = world.page.waitForResponse((r) => r.request().method() === 'POST' && request.test(r.url()), { timeout: budget(world) });
  await click(world, dialog.getByRole('button', { name: button, exact: true }), button);
  const response = await sent;
  const body = await response.json().catch(() => ({}));
  return { response, body };
}

/**
 * Add a note to the lead or the person whose page is open ("Note", then
 * "Save Note").
 *
 * Example #1: When I add the note "Webship test note: she asked for a call back"
 * Example #2: When we add the note "Webship test note"
 * Example #3: And I add the note "Webship test note: send the price list"
 * Example #4: When I add the note "Webship test note: met at the fair"
 * Example #5: Then I add the note "Webship test note: follow up next week"
 */
When(/^(I |we )*add the note "([^"]*)"$/, async function (pronounCase, text) {
  const dialog = await openRecordAction(this, 'Note');
  await fillLocator(this.page, dialog.locator('textarea[name="comment"]'), text, 'comment');
  const { response, body } = await sendDialog(this, dialog, 'Save Note', /\/activities\/create/);
  if (!response.ok()) throw friendly({ message: `The site refused the note: ${response.status()} ${body.message || ''}`.trim(), hint: 'A note needs its text.' });
});

/** "2026-12-28 10:00" as the activity form takes it ("Y-m-d H:i:S"). */
function scheduleValue(text) {
  const t = clean(text);
  return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(t) ? `${t}:00` : t;
}

/**
 * Schedule an activity (a call, a meeting or a lunch) on the lead or the
 * person whose page is open: "Activity", its kind from the dialog's title,
 * the title, the time ("YYYY-MM-DD HH:MM") and, optionally, a participant (a
 * user or a person, chosen in the dialog's search). A meeting is refused when
 * it overlaps another; give it a participant.
 *
 * Example #1: When I schedule the "Call" activity "Webship test call" from "2027-03-01 10:00" to "2027-03-01 10:30"
 * Example #2: When I schedule the "Meeting" activity "Webship test meeting" from "2027-03-02 14:00" to "2027-03-02 15:00" with "Ada Admin"
 * Example #3: And we schedule the "Lunch" activity "Webship test lunch" from "2027-03-03 12:00" to "2027-03-03 13:00"
 * Example #4: When I schedule the "Meeting" activity "Webship test demo" from "2027-03-04 09:00" to "2027-03-04 10:00" with "Lina Hart"
 * Example #5: When I schedule the "Call" activity "Webship test follow-up" from "2027-03-05 16:00" to "2027-03-05 16:15" with "Sam Sales"
 */
When(/^(I |we )*schedule the "(Call|Meeting|Lunch)" activity "([^"]*)" from "([^"]*)" to "([^"]*)"(?: with "([^"]*)")?$/, OWN_LENGTH, flow(async function (pronounCase, kind, title, from, to, participant) {
  const dialog = await openRecordAction(this, 'Activity');
  const heading = dialog.getByRole('heading', { name: /Add Activity/ });
  if (!new RegExp(`- ${kind}\\b`).test(clean(await heading.innerText()))) {
    await click(this, heading, 'the kind of the activity');
    await click(this, dialog.locator('li').filter({ hasText: new RegExp(`^\\s*${kind}\\s*$`) }).first(), kind);
    await eventually(this, async () => clean(await heading.innerText()), (t) => new RegExp(`- ${kind}\\b`).test(t), () => friendly({ message: `The activity dialog did not switch to "${kind}".`, hint: 'Its title ("Add Activity - Call") opens the list of kinds.' }));
  }
  await fillLocator(this.page, dialog.locator('input[name="title"]'), title, 'title');
  if (participant) {
    const search = dialog.locator('input[placeholder="Type to search participants"]');
    const answer = this.page.waitForResponse((r) => /search/.test(r.url()), { timeout: budget(this) }).catch(timeoutIsFine);
    await fillLocator(this.page, search, participant, 'Type to search participants');
    await answer;
    const item = dialog.locator('li').filter({ hasText: new RegExp(`^\\s*${escapeRegExp(participant)}\\s*$`) }).filter({ visible: true }).last();
    await item.waitFor({ state: 'visible', timeout: budget(this) }).catch(async () => {
      throw friendly({ message: `The participants search offers no "${participant}".`, hint: 'Name a user or a person as they are named in the admin.' });
    });
    await click(this, item, participant);
  }
  for (const [name, value] of [['schedule_from', from], ['schedule_to', to]]) {
    const field = dialog.locator(`input[name="${name}"]`);
    await fillLocator(this.page, field, scheduleValue(value), name === 'schedule_from' ? 'Schedule From' : 'Schedule To');
    // The date picker takes the typed value when the field is left, as a person leaves it.
    await field.press('Tab');
  }
  const { response, body } = await sendDialog(this, dialog, 'Save Activity', /\/activities\/create/);
  this.__crmLastActivity = { response: response.status(), message: body.message || '' };
  if (!response.ok()) throw friendly({ message: `The site refused the ${kind.toLowerCase()} "${title}": ${response.status()} ${body.message || ''}`.trim(), hint: body.message && /another meeting/i.test(body.message) ? 'A meeting that overlaps another is refused; give it a participant, or another time.' : 'An activity needs a title and its times (from before to).' });
}));

/** The activity items of the record's page by title (or a note's text): [{ title, text }]. */
async function activityItems(world) {
  return world.page.locator('button.icon-more').locator('xpath=ancestor::div[3]').evaluateAll((els) => els.map((el) => {
    const first = el.querySelector('p');
    return { title: first ? first.textContent.replace(/\s+/g, ' ').trim() : '', text: el.textContent.replace(/\s+/g, ' ').trim() };
  })).catch(() => []);
}

/** The tab of the activities of the record's page (All, Planned, Notes, Calls, Meetings, Lunches, Files, Emails). */
async function activityTab(world, tab) {
  const el = world.page.locator('div, span, a, button').filter({ hasText: new RegExp(`^\\s*${escapeRegExp(tab)}\\s*$`) }).filter({ visible: true }).last();
  if (!(await el.count())) throw friendly({ message: `The page has no "${tab}" tab of activities.`, hint: 'The tabs are All, Planned, Notes, Calls, Meetings, Lunches, Files, Emails, Changelogs.' });
  await click(world, el, tab);
}

/** The item of an activity by its title, or a note by its text. */
async function activityItem(world, title) {
  // A tab may hide it: the item is looked for in "All" when the open tab does not show it.
  if (!(await activityItems(world)).some((i) => i.title === title)) await activityTab(world, 'All');
  const items = world.page.locator('button.icon-more').locator('xpath=ancestor::div[3]').filter({ has: world.page.locator('p', { hasText: new RegExp(`^\\s*${escapeRegExp(title)}\\s*$`) }) });
  await items.first().waitFor({ state: 'attached', timeout: budget(world) }).catch(async () => {
    throw friendly({ message: `The page lists no activity "${title}". It lists: ${listed((await activityItems(world)).map((i) => i.title))}.`, hint: 'Name an activity by its title, or a note by its text; open the lead or the person first.' });
  });
  return items.first();
}

/**
 * Assert the activities of the lead or the person whose page is open: a call,
 * a meeting or a lunch by its title, a note by its text; with a tab, only the
 * ones of that tab ("Notes", "Calls", "Meetings", "Planned", "Emails").
 *
 * Example #1: Then the activities should list "Webship test call"
 * Example #2: Then the "Meetings" activities should list "Webship test meeting"
 * Example #3: And the "Notes" activities should list "Webship test note"
 * Example #4: Then the activities should not list "Webship test call"
 * Example #5: And the "Calls" activities should list "First call with Lina"
 */
Then(/^the(?: "([^"]*)")? activities should( not)* list "([^"]*)"$/, async function (tab, notCase, title) {
  if (tab) await activityTab(this, tab);
  await eventually(this, () => activityItems(this), (items) => Array.isArray(items) && (notCase ? !items.some((i) => i.title === title) : items.some((i) => i.title === title)),
    (items) => friendly({ message: `Expected the${tab ? ` "${tab}"` : ''} activities ${notCase ? 'not ' : ''}to list "${title}". They list ${listed(Array.isArray(items) ? items.map((i) => i.title) : [])}.`, hint: 'Open the lead or the person first; a note is named by its text.' }));
});

/** Open the menu of an activity item and choose an entry. */
async function activityMenu(world, title, entry) {
  const item = await activityItem(world, title);
  await click(world, item.locator('button.icon-more').first(), `the menu of "${title}"`);
  const choice = item.locator('li').filter({ hasText: new RegExp(`^\\s*${escapeRegExp(entry)}\\s*$`) }).filter({ visible: true }).first();
  await choice.waitFor({ state: 'visible', timeout: budget(world) }).catch(async () => {
    const entries = await item.locator('li').allInnerTexts().catch(() => []);
    throw friendly({ message: `The activity "${title}" offers no "${entry}". It offers: ${listed(entries)}.`, hint: 'A done activity no longer offers "Mark as Done"; a note offers only "Delete".' });
  });
  return choice;
}

/**
 * Mark an activity of the record's page as done (its menu, "Mark as Done",
 * then "Agree").
 *
 * Example #1: When I mark the activity "Webship test call" as done
 * Example #2: When we mark the activity "Webship test meeting" as done
 * Example #3: And I mark the activity "Webship test lunch" as done
 * Example #4: When I mark the activity "Webship test follow-up" as done
 * Example #5: Then I mark the activity "Webship test call" as done
 */
When(/^(I |we )*mark the activity "([^"]*)" as done$/, async function (pronounCase, title) {
  const choice = await activityMenu(this, title, 'Mark as Done');
  await click(this, choice, 'Mark as Done');
  const agree = this.page.getByRole('button', { name: 'Agree', exact: true }).filter({ visible: true });
  await agree.waitFor({ state: 'visible', timeout: budget(this) });
  const saved = this.page.waitForResponse((r) => /\/activities\/edit\//.test(r.url()) && r.request().method() !== 'GET', { timeout: budget(this) });
  await click(this, agree, 'Agree');
  const response = await saved;
  if (!response.ok()) throw friendly({ message: `The site refused to mark "${title}" as done: ${response.status()}.`, hint: 'The role of the account needs the activities edit permission.' });
});

/**
 * Assert that an activity of the record's page is done (or still planned):
 * its menu offers "Mark as Done" only while it is planned.
 *
 * Example #1: Then the activity "Webship test call" should be done
 * Example #2: Then the activity "Webship test meeting" should not be done
 * Example #3: And the activity "Webship test call" should be done
 * Example #4: Then the activity "First call with Lina" should not be done
 * Example #5: And the activity "Webship test lunch" should be done
 */
Then(/^the activity "([^"]*)" should( not)* be done$/, async function (title, notCase) {
  const read = async () => {
    const item = await activityItem(this, title);
    return item.locator('li').filter({ hasText: /^\s*Mark as Done\s*$/ }).count();
  };
  await eventually(this, read, (n) => typeof n === 'number' && (notCase ? n > 0 : n === 0),
    () => friendly({ message: `Expected the activity "${title}" ${notCase ? 'to be planned' : 'to be done'}, it is ${notCase ? 'done' : 'still planned'}.`, hint: 'Reload the record\'s page after a change made elsewhere.' }));
});

/**
 * Delete an activity of the record's page (its menu, "Delete", then "Agree").
 *
 * Example #1: When I delete the activity "Webship test call"
 * Example #2: When we delete the activity "Webship test meeting"
 * Example #3: And I delete the activity "Webship test note"
 * Example #4: When I delete the activity "Webship test lunch"
 * Example #5: Then I delete the activity "Webship test follow-up"
 */
When(/^(I |we )*delete the activity "([^"]*)"$/, async function (pronounCase, title) {
  const choice = await activityMenu(this, title, 'Delete');
  await click(this, choice, 'Delete');
  const agree = this.page.getByRole('button', { name: 'Agree', exact: true }).filter({ visible: true });
  await agree.waitFor({ state: 'visible', timeout: budget(this) });
  const answer = this.page.waitForResponse((r) => r.request().method() === 'DELETE', { timeout: budget(this) });
  await click(this, agree, 'Agree');
  const response = await answer;
  if (!response.ok()) throw friendly({ message: `The site refused to delete the activity "${title}": ${response.status()}.`, hint: 'The role of the account needs the activities delete permission.' });
  await eventually(this, () => activityItems(this), (items) => Array.isArray(items) && !items.some((i) => i.title === title), () => friendly({ message: `The activity "${title}" is still listed after it was deleted.`, hint: 'Reload the record\'s page.' }));
});

// ---------------------------------------------------------------------------
// Mail
// ---------------------------------------------------------------------------

/**
 * Send a mail from the lead whose page is open ("Mail"): to its contact
 * person (the dialog starts with the person's address) or to an address
 * given, with a subject and a text. Mail of the test site goes to the local
 * mail catcher, never out.
 *
 * Example #1: When I send the mail "Webship test mail" with the text "Here is the plan."
 * Example #2: When I send the mail "Webship test offer" to "omar.vale@example.org" with the text "The offer is attached."
 * Example #3: And we send the mail "Webship test mail" with the text "Thank you for the call."
 * Example #4: When I send the mail "Webship test reminder" with the text "A reminder about Monday."
 * Example #5: When I send the mail "Webship test mail" to "lina.hart@example.com" with the text "See you soon."
 */
When(/^(I |we )*send the mail "([^"]*)"(?: to "([^"]*)")? with the text "([^"]*)"$/, OWN_LENGTH, flow(async function (pronounCase, subject, to, text) {
  const dialog = await openRecordAction(this, 'Mail');
  if (to) {
    const chips = dialog.locator('input[name^="reply_to["]');
    if (!(await chips.evaluateAll((els) => els.map((e) => e.value))).includes(to)) {
      const field = dialog.locator('input[name="temp-reply_to"]');
      await fillLocator(this.page, field, to, 'To');
      await field.press('Enter');
    }
  }
  await fillLocator(this.page, dialog.locator('input[name="subject"]'), subject, 'Subject');
  const editor = await this.page.evaluate(() => !!(window.tinymce && window.tinymce.get('reply')));
  if (editor) await this.page.evaluate((t) => window.tinymce.get('reply').setContent(`<p>${t}</p>`), text);
  else await fillLocator(this.page, dialog.locator('textarea[name="reply"]'), text, 'Reply');
  const { response, body } = await sendDialog(this, dialog, 'Send', /\/emails/);
  if (!response.ok()) throw friendly({ message: `The site refused the mail "${subject}": ${response.status()} ${body.message || ''}`.trim(), hint: `Errors: ${listed(await fieldErrors(this))}. A mail needs an address, a subject and a text.` });
}));

/**
 * Assert that a mail reached the local mail catcher, by its subject (a part
 * of it) and its address (or an account's handle), and remember it.
 *
 * Example #1: Then a mail "Webship test mail" should reach "lina.hart@example.com"
 * Example #2: Then a mail "Activity created: Webship test meeting" should reach "administrator"
 * Example #3: And a mail "Webship test offer" should reach "omar.vale@example.org"
 * Example #4: Then a mail "Webship test reminder" should reach "lina.hart@example.com"
 * Example #5: And a mail "Webship test" should reach "maya.stone@example.com"
 */
Then(/^a mail "([^"]*)" should reach "([^"]*)"$/, OWN_LENGTH, flow(async function (subject, who) {
  const users = (this.parameters && this.parameters.users) || {};
  const address = users[who] ? (users[who].email || who) : who;
  const found = await eventually(this, () => mailsTo(this, address, subject), (all) => Array.isArray(all) && all.length > 0,
    (all) => friendly({ message: `No mail "${subject}" reached "${address}" in the mail catcher${all && all.error ? ` (${all.error.message})` : ''}.`, hint: 'The site sends its mail to the mail catcher of the project (DDEV: the site\'s address on port 8026; mailUrl in cucumber.js). Check MAIL_HOST and MAIL_PORT in the site\'s .env.' }), mailWait(this));
  this.__crmMails = [...(this.__crmMails || []), ...found.map((m) => m.id)];
}));

/**
 * Remove from the mail catcher the mails a scenario made (the ones the steps
 * above found), so the catcher holds what it held before.
 *
 * Example #1: When I remove the mails of this scenario from the mail catcher
 * Example #2: When we remove the mails of this scenario from the mail catcher
 * Example #3: And I remove the mails of this scenario from the mail catcher
 * Example #4: Then I remove the mails of this scenario from the mail catcher
 * Example #5: Given I remove the mails of this scenario from the mail catcher
 */
When(/^(I |we )*remove the mails of this scenario from the mail catcher$/, async function (pronounCase) {
  const { mailUrl } = require('./crm-helpers');
  const ids = this.__crmMails || [];
  if (!ids.length) return;
  const response = await this.page.context().request.delete(`${mailUrl(this)}/api/v1/messages`, { data: { IDs: ids }, ignoreHTTPSErrors: true });
  if (!response.ok()) throw friendly({ message: `The mail catcher refused to remove ${ids.length} mail(s): ${response.status()}.`, hint: 'Check mailUrl in cucumber.js.' });
  this.__crmMails = [];
});

// ---------------------------------------------------------------------------
// Quotes
// ---------------------------------------------------------------------------

/** Fill in and send the new-quote form (the two steps below). */
async function createQuote(world, subject, person, quantity, product, table) {
  const page = world.page;
  await open(world, adminUrl(world, 'quotes/create'));
  await fillField(world, 'Subject', subject);
  const given = new Map((table ? table.raw() : []).map(([k, v]) => [clean(k), v]));
  if (!given.has('Sales Owner')) {
    const owner = await page.locator('#user_id option').first().innerText();
    await fillField(world, 'Sales Owner', clean(owner));
  }
  if (!given.has('Expired At')) {
    const date = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    await fillField(world, 'Expired At', date);
  }
  for (const [label, value] of given) await fillField(world, label, value);
  await chooseInLookup(world, page.locator('label[for="person_id"]').locator('xpath=..'), person);
  await fillLocator(world.page, page.locator('textarea[name="billing_address[address]"]'), '1 Example Street', 'Address');
  await page.locator('select[name="billing_address[country]"]').selectOption('US');
  await page.locator('select[name="billing_address[state]"]').selectOption('CA');
  await fillLocator(world.page, page.locator('input[name="billing_address[city]"]'), 'Springfield', 'City');
  await fillLocator(world.page, page.locator('input[name="billing_address[postcode]"]'), '90001', 'Postcode');
  await setChecked(page.locator('#shipping_address_same_as_billing'), true, { timeout: budget(world) });
  const row = page.locator('tbody tr').first();
  await chooseInLookup(world, row.locator('td').first(), product);
  const qty = row.locator('td').nth(1);
  await click(world, qty.locator('i').first(), `the quantity of "${product}"`);
  await fillLocator(world.page, qty.locator('input[type="text"]'), String(quantity), `the quantity of "${product}"`);
  await click(world, qty.locator('button').first(), `the quantity of "${product}"`);
  await eventually(world, async () => clean(await qty.innerText()), (t) => t === String(quantity), () => friendly({ message: `The quantity of "${product}" did not change to ${quantity}.`, hint: 'The quantity cell is edited in place: its pencil, the number, then its tick.' }));
  await pressAndWait(world, 'Save Quote', { request: /\/quotes\/create/ });
  await page.waitForURL((url) => !/\/quotes\/create/.test(url.pathname), { timeout: budget(world) }).catch(timeoutIsFine);
  if (/\/quotes\/create/.test(page.url())) {
    throw friendly({ message: `The site did not take the quote "${subject}". Errors: ${listed(await fieldErrors(world))}; notices: ${listed(await notices(world))}.`, hint: 'A quote needs a subject, a sales owner, an expiry date, a person, a billing address and an item.' });
  }
}

/**
 * Create a quote with the new-quote form: its subject, the person it is for,
 * the first sales owner, an expiry date a month ahead, a made-up billing
 * address used for shipping too, and one item: a product (chosen in its
 * lookup) with a quantity.
 *
 * Example #1: When I create the quote "Webship test quote" for the person "Lina Hart" with 3 of the product "Starter Plan"
 * Example #2: When we create the quote "Webship test offer" for the person "Omar Vale" with 10 of the product "Support Hours"
 * Example #3: And I create the quote "Webship test quote" for the person "Maya Stone" with 1 of the product "Growth Plan"
 * Example #4: Given I create the quote "Webship test quote" for the person "Lina Hart" with 2 of the product "Growth Plan"
 * Example #5: When I create the quote "Webship test renewal" for the person "Omar Vale" with 5 of the product "Starter Plan"
 */
When(/^(I |we )*create the quote "([^"]*)" for the person "([^"]*)" with (\d+) of the product "([^"]*)"$/, OWN_LENGTH, flow(async function (pronounCase, subject, person, quantity, product) {
  await createQuote(this, subject, person, quantity, product, null);
}));

/**
 * Create a quote as above, with more fields of the new-quote form from a
 * table of labels and values (`| Description | ... |`, `| Expired At |
 * 2027-02-01 |`, `| Sales Owner | Mina Manager |`).
 *
 * Example #1: When I create the quote "Webship test quote" for the person "Lina Hart" with 3 of the product "Starter Plan" and:
 * Example #2: When we create the quote "Webship test offer" for the person "Omar Vale" with 10 of the product "Support Hours" and:
 * Example #3: And I create the quote "Webship test quote" for the person "Maya Stone" with 1 of the product "Growth Plan" and:
 * Example #4: Given I create the quote "Webship test quote" for the person "Lina Hart" with 2 of the product "Growth Plan" and:
 * Example #5: When I create the quote "Webship test renewal" for the person "Omar Vale" with 5 of the product "Starter Plan" and:
 */
When(/^(I |we )*create the quote "([^"]*)" for the person "([^"]*)" with (\d+) of the product "([^"]*)" and:$/, OWN_LENGTH, flow(async function (pronounCase, subject, person, quantity, product, table) {
  await createQuote(this, subject, person, quantity, product, table);
}));

module.exports = { boardStages, stageCards, currentStage, activityItems };
