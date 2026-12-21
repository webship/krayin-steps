'use strict';

// The session: signing in by a handle of the users registry or by an email
// address and a password, the refusal of the sign-in form, signing out, who is
// signed in, the screens of the admin by their names, the main menu a role
// gets, and the refusal of a page a role may not open.
//
// Accounts are configuration, not test data: they are listed in cucumber.js
// (`worldParameters.users`) and made once by the build of the site. A feature
// never creates or deletes users.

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
  resolveUser,
  notices,
  fieldErrors,
  signedInAs,
  submitLogin,
  forgetSession,
  logInAs,
} = require('./crm-helpers');

/**
 * Log in as an account of the users registry (`worldParameters.users` in
 * cucumber.js), by its handle. An account that logged in earlier in the run
 * takes its session over; otherwise the step signs in through the sign-in
 * form. The browser ends on the dashboard.
 *
 * Example #1: Given I am a logged in user with the "administrator" user
 * Example #2: Given we are a logged in user with the "manager" user
 * Example #3: Given I am a logged in user with "sales"
 * Example #4: And I am a logged in user with the "sales" user
 * Example #5: Given I am a logged in user with the "manager" user
 */
Given(/^(I am |we are )*a logged in user with( the)* "([^"]*)"( user)*$/, OWN_LENGTH, flow(async function (pronounCase, theCase, handle, userCase) {
  await logInAs(this, handle);
}));

/**
 * Sign in through the sign-in form as an account of the users registry, as a
 * person does: a new session, never one taken over. The step fails when the
 * site refuses it.
 *
 * Example #1: When I log in as "sales" with the sign-in form
 * Example #2: When we log in as "manager" with the sign-in form
 * Example #3: And I log in as "administrator" with the sign-in form
 * Example #4: Given I log in as "sales" with the sign-in form
 * Example #5: When I log in as "manager" with the sign-in form
 */
When(/^(I |we )*log in as "([^"]*)" with the sign-in form$/, OWN_LENGTH, flow(async function (pronounCase, handle) {
  forgetSession(this);
  await logInAs(this, handle, { form: true });
}));

/**
 * Send the sign-in form with an email address and a password. The step does
 * not expect the site to take it: assert the outcome with the next step.
 *
 * Example #1: When I sign in with the email "sales@example.com" and the password "Not-the-password-1"
 * Example #2: When we sign in with the email "nobody@example.com" and the password "Whatever-123!"
 * Example #3: And I sign in with the email "manager@example.com" and the password "wrong"
 * Example #4: When I sign in with the email "not-an-address" and the password "Something-1"
 * Example #5: When I sign in with the email "administrator@example.com" and the password "Wrong-password-2"
 */
When(/^(I |we )*sign in with the email "([^"]*)" and the password "([^"]*)"$/, OWN_LENGTH, flow(async function (pronounCase, email, password) {
  await this.page.context().clearCookies();
  forgetSession(this);
  await submitLogin(this, { email, password });
}));

/**
 * Assert the refusal the sign-in form shows after a sign-in the site did not
 * take: its notice, or the error under a field.
 *
 * Example #1: Then the sign-in should be refused with "The credentials do not match our records."
 * Example #2: Then the sign-in should be refused with "do not match our records"
 * Example #3: And the sign-in should be refused with "The credentials do not match"
 * Example #4: Then the sign-in should be refused with "The Email Address field must be a valid email"
 * Example #5: And the sign-in should be refused with "our records"
 */
Then(/^the sign-in should be refused with "([^"]*)"$/, async function (expected) {
  // The refusal is a toast that goes after a few seconds: a failure names the last one it saw.
  let seen = '';
  await eventually(this, async () => {
    const text = [...await notices(this), ...await fieldErrors(this)].join(' | ');
    if (text) seen = text;
    return text;
  }, (text) => typeof text === 'string' && text.includes(expected),
    () => friendly({
      message: `Expected the sign-in form to refuse with "${expected}", found ${seen ? `"${seen}"` : 'no refusal'} (${this.page.url()}).`,
      hint: 'The refusal shows as a notice at the foot of the sign-in form, or under a field. Send the form first (I sign in with the email "..." and the password "...").',
    }));
  if (!/\/admin\/login/.test(this.page.url())) {
    throw friendly({ message: `The sign-in was refused, but the browser is on ${this.page.url()}.`, hint: 'A refused sign-in stays on /admin/login.' });
  }
});

/**
 * Assert who is signed in: the email address of the account page names the
 * account of the users registry (by its handle); without a handle, that
 * somebody (or nobody) is signed in.
 *
 * Example #1: Then I should be signed in as "sales"
 * Example #2: Then we should be signed in as "administrator"
 * Example #3: Then I should be signed in
 * Example #4: Then I should not be signed in
 * Example #5: And I should be signed in as "manager"
 */
Then(/^(I |we )*should( not)* be signed in(?: as "([^"]*)")?$/, async function (pronounCase, notCase, handle) {
  const email = await signedInAs(this);
  if (notCase) {
    if (email) throw friendly({ message: `Expected nobody to be signed in, found "${email}".`, hint: 'Sign out first (I sign out), or start as a visitor (I am an anonymous user).' });
    return;
  }
  if (!email) throw friendly({ message: 'Expected somebody to be signed in, found a visitor: the account page sent the browser to the sign-in form.', hint: 'Sign in first (I am a logged in user with the "..." user).' });
  if (handle) {
    const user = resolveUser(this, handle);
    if (email.toLowerCase() !== user.email.toLowerCase()) {
      throw friendly({ message: `Expected "${handle}" (${user.email}) to be signed in, found "${email}".`, hint: 'The account page (/admin/account) shows the email address of the account signed in.' });
    }
  }
});

/**
 * Sign out as a person does: the account menu of the page header (its round
 * button), then "Sign Out". The session ends on the server.
 *
 * Example #1: When I sign out
 * Example #2: When we sign out
 * Example #3: And I sign out
 * Example #4: Then I sign out
 * Example #5: Given I sign out
 */
When(/^(I |we )*sign out$/, async function (pronounCase) {
  const page = this.page;
  forgetSession(this);
  await open(this, adminUrl(this, 'dashboard'));
  if (/\/admin\/login/.test(page.url())) {
    throw friendly({ message: 'Nobody is signed in: the dashboard sent the browser to the sign-in form.', hint: 'Sign in first (I am a logged in user with the "..." user).' });
  }
  // The account menu is the round button with the account's initial, the last one of the page header.
  const menu = page.locator('header button').filter({ hasText: /^\s*\S{1,2}\s*$/ }).last();
  await click(this, menu, 'the account menu');
  const link = page.getByRole('link', { name: 'Sign Out' });
  await link.waitFor({ state: 'visible', timeout: budget(this) });
  await Promise.all([page.waitForURL(/\/admin\/login/, { timeout: budget(this) }), click(this, link, 'Sign Out')]);
});

/**
 * Open a screen of the admin by its name, as the main menu and the settings
 * page name it, and wait for it to load: Dashboard, Leads, Leads list, New
 * lead, Quotes, New quote, Activities, Inbox, Sent mail, Mail trash, Persons, New person,
 * Organizations, New organization, Products, New product, Settings, Groups,
 * Roles, New role, Users, Pipelines, New pipeline, Sources, Types,
 * Attributes, New attribute, Web forms, New web form, Tags, My account.
 *
 * Example #1: When I open the "Leads" screen
 * Example #2: When we open the "Persons" screen
 * Example #3: And I open the "New product" screen
 * Example #4: Given I open the "Pipelines" screen
 * Example #5: When I open the "Web forms" screen
 */
When(/^(I |we )*open the "([^"]*)" screen$/, async function (pronounCase, name) {
  const response = await open(this, adminUrl(this, screenPath(name)));
  this.__crmLastStatus = response ? response.status : 0;
});

const REFUSAL = /not allowed to access this page/i;

/**
 * Assert that the site refused the page that was opened: its "401" page
 * ("Oops! Looks like you're not allowed to access this page."). A role
 * without the permission gets it; a visitor gets the sign-in form instead.
 *
 * Example #1: Then I should be refused access to the page
 * Example #2: Then we should be refused access to the page
 * Example #3: Then I should not be refused access to the page
 * Example #4: And I should be refused access to the page
 * Example #5: And I should not be refused access to the page
 */
Then(/^(I |we )*should( not)* be refused access to the page$/, async function (pronounCase, notCase) {
  const text = clean(await this.page.locator('body').innerText().catch(() => ''));
  const refused = REFUSAL.test(text);
  if (notCase && refused) {
    throw friendly({ message: `The site refused ${this.page.url()}: "${text.slice(0, 120)}".`, hint: 'The role of the account has no permission for this page (Settings > Roles).' });
  }
  if (!notCase && !refused) {
    const where = /\/admin\/login/.test(this.page.url()) ? 'the sign-in form (a visitor)' : `the page "${clean(await this.page.title())}"`;
    throw friendly({ message: `Expected the site to refuse ${this.page.url()}, found ${where}.`, hint: 'A page the role may not open answers with the "401" page. Open it as the account first (I open the "..." screen).' });
  }
});

/**
 * Assert an entry of the main menu (the left sidebar) the account is given,
 * by its name: the menu shows only what the role allows.
 *
 * Example #1: Then the main menu should offer "Settings"
 * Example #2: Then the main menu should not offer "Settings"
 * Example #3: And the main menu should offer "Leads"
 * Example #4: And the main menu should not offer "Quotes"
 * Example #5: Then the main menu should offer "Contacts"
 */
Then(/^the main menu should( not)* offer "([^"]*)"$/, async function (notCase, name) {
  const entries = await this.page.locator('nav a p').allInnerTexts().then((all) => all.map(clean).filter(Boolean)).catch(() => []);
  if (!entries.length) throw friendly({ message: `No main menu on ${this.page.url()}.`, hint: 'Sign in and open a screen of the admin first.' });
  const has = entries.some((e) => e.toLowerCase() === clean(name).toLowerCase());
  if (notCase && has) throw friendly({ message: `The main menu offers "${name}". Entries: ${listed(entries)}.`, hint: 'The role of the account allows it (Settings > Roles).' });
  if (!notCase && !has) throw friendly({ message: `The main menu does not offer "${name}". Entries: ${listed(entries)}.`, hint: 'Name an entry as the menu shows it; the role of the account may not allow it.' });
});

/**
 * Assert that the page is (or is not) the sign-in form of the admin: where a
 * visitor is sent for any page of the admin.
 *
 * Example #1: Then I should see the sign-in form
 * Example #2: Then we should see the sign-in form
 * Example #3: Then I should not see the sign-in form
 * Example #4: And I should see the sign-in form
 * Example #5: And I should not see the sign-in form
 */
Then(/^(I |we )*should( not)* see the sign-in form$/, async function (pronounCase, notCase) {
  const form = this.page.getByRole('button', { name: 'Sign In' });
  if (notCase) {
    await eventually(this, () => form.count(), (n) => n === 0, () => friendly({ message: `The page shows the sign-in form (${this.page.url()}).`, hint: 'The session ended, or the account was never signed in.' }));
    return;
  }
  await form.waitFor({ state: 'visible', timeout: budget(this) }).catch(() => {
    throw friendly({ message: `Expected the sign-in form, found ${this.page.url()}.`, hint: 'A visitor is sent to /admin/login for every page of the admin; sign out first (I sign out).' });
  });
});
