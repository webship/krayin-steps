@session
Feature: Signing in and out, and what each role may open
  The accounts are made by the build of the site; a scenario never creates one.

  Scenario: An account signs in with the sign-in form and signs out
    When I log in as "sales" with the sign-in form
    Then I should be signed in as "sales"
    When I sign out
    Then I should not be signed in

  @js-off
  Scenario: A wrong password is refused
    When I sign in with the email "sales@example.com" and the password "Not-the-password-1"
    Then the sign-in should be refused with "The credentials do not match our records."
    And I should not be signed in

  Scenario: A visitor is sent to the sign-in form
    Given I am an anonymous user
    When I open the "Leads" screen
    Then I should see the sign-in form

  Scenario: The administrator gets the whole main menu
    Given I am a logged in user with the "administrator" user
    When I open the "Dashboard" screen
    Then the main menu should offer "Settings"
    And the main menu should offer "Quotes"
    And I should be signed in as "administrator"

  @js-off
  Scenario: The sales role gets no settings and no quotes
    Given I am a logged in user with the "sales" user
    When I open the "Dashboard" screen
    Then the main menu should offer "Leads"
    And the main menu should not offer "Settings"
    And the main menu should not offer "Quotes"
    When I open the "Roles" screen
    Then I should be refused access to the page
    When I open the "Quotes" screen
    Then I should be refused access to the page
    When I open the "Persons" screen
    Then I should not be refused access to the page
