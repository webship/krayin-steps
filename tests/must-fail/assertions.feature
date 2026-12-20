@must-fail
Feature: Assertions that must fail
  Each scenario asserts what the test site is not, at its last step. tests/check-must-fail.js runs them and checks that
  each one fails with the message of its description and a hint, so that a step that would pass anywhere is caught.
  They only read the site.

  Scenario: An account is not another
    Fails with: Expected "manager" (manager@example.com) to be signed in, found "sales@example.com".
    Given I am a logged in user with the "sales" user
    Then I should be signed in as "manager"

  Scenario: A signed-in account is not a visitor
    Fails with: Expected nobody to be signed in, found "sales@example.com".
    Given I am a logged in user with the "sales" user
    Then I should not be signed in

  Scenario: A visitor is not signed in
    Fails with: Expected somebody to be signed in, found a visitor
    Given I am an anonymous user
    Then I should be signed in

  @js-off
  Scenario: A wrong password is not refused with another message
    Fails with: Expected the sign-in form to refuse with "Your account is locked", found "Error: The credentials do not match our records."
    When I sign in with the email "sales@example.com" and the password "Not-the-password-1"
    Then the sign-in should be refused with "Your account is locked"

  Scenario: A page the role may open is not refused
    Fails with: Expected the site to refuse
    Given I am a logged in user with the "sales" user
    When I open the "Persons" screen
    Then I should be refused access to the page

  @js-off
  Scenario: A page the role may not open is refused
    Fails with: The site refused
    Given I am a logged in user with the "sales" user
    When I open the "Roles" screen
    Then I should not be refused access to the page

  Scenario: The sales role has no settings in its menu
    Fails with: The main menu does not offer "Settings".
    Given I am a logged in user with the "sales" user
    When I open the "Dashboard" screen
    Then the main menu should offer "Settings"

  Scenario: The administrator has settings in the menu
    Fails with: The main menu offers "Settings".
    Given I am a logged in user with the "administrator" user
    When I open the "Dashboard" screen
    Then the main menu should not offer "Settings"

  Scenario: A screen that does not exist
    Fails with: No screen "Invoices".
    Given I am a logged in user with the "administrator" user
    When I open the "Invoices" screen

  Scenario: A list does not hold a row it does not show
    Fails with: The list shows no row "Nobody Here".
    Given I am a logged in user with the "administrator" user
    When I open the "Persons" screen
    Then the list should show the row "Nobody Here"

  Scenario: A list does not hold a row it shows
    Fails with: The list still shows a row "Lina Hart"
    Given I am a logged in user with the "administrator" user
    When I open the "Persons" screen
    Then the list should not show the row "Lina Hart"

  Scenario: A list does not hold another number of rows
    Fails with: Expected the list to hold 7 record(s), it holds 3.
    Given I am a logged in user with the "administrator" user
    When I open the "Persons" screen
    Then the list should show 7 rows

  Scenario: A row does not show what it does not
    Fails with: The row "Omar Vale" does not show "Bluefield Trading".
    Given I am a logged in user with the "administrator" user
    When I open the "Persons" screen
    Then the row "Omar Vale" should show "Bluefield Trading"

  Scenario: A role without deletes gets no delete action
    Fails with: The row "Omar Vale" offers no delete action.
    Given I am a logged in user with the "sales" user
    When I open the "Persons" screen
    Then the row "Omar Vale" should offer to be deleted

  Scenario: A form has no field it does not show
    Fails with: No field "Shoe Size"
    Given I am a logged in user with the "administrator" user
    When I open the "New person" screen
    And I fill in the record form with:
      | Shoe Size | 42 |

  Scenario: A list does not offer an option it does not have
    Fails with: The list "Sales Owner" has no option "Nobody".
    Given I am a logged in user with the "administrator" user
    When I open the "New lead" screen
    And I fill in the record form with:
      | Sales Owner | Nobody |

  Scenario: A field does not show an error it does not have
    Fails with: Expected the field "Name" to show the error "The Name is too long"
    Given I am a logged in user with the "administrator" user
    When I open the "New person" screen
    And I save the form with "Save Person"
    Then the "Name" field should show the error "The Name is too long"

  Scenario: A field does not hold another value
    Fails with: Expected the field "Sales Owner" to hold "Sam Sales"
    Given I am a logged in user with the "administrator" user
    When I open the "New lead" screen
    And I fill in the record form with:
      | Sales Owner | Mina Manager |
    Then the "Sales Owner" field should hold "Sam Sales"

  Scenario: No notice shows without a change
    Fails with: Expected the notice "Person created successfully."
    Given I am a logged in user with the "administrator" user
    When I open the "Persons" screen
    Then I should see the notice "Person created successfully."

  Scenario: A stage does not hold a lead of another stage
    Fails with: Expected the "New" stage to hold the lead "Cedar annual support".
    Given I am a logged in user with the "administrator" user
    When I open the "Leads" screen
    Then the "New" stage should hold the lead "Cedar annual support"

  Scenario: A stage does not hold a lead it holds
    Fails with: Expected the "New" stage not to hold the lead "Bluefield website refresh".
    Given I am a logged in user with the "administrator" user
    When I open the "Leads" screen
    Then the "New" stage should not hold the lead "Bluefield website refresh"

  Scenario: A stage does not hold another count
    Fails with: Expected the "Prospect" stage to hold 4 lead(s), it shows 1.
    Given I am a logged in user with the "administrator" user
    When I open the "Leads" screen
    Then the "Prospect" stage should hold 4 leads

  Scenario: The board has no stage it does not show
    Fails with: The board has no stage "Invoiced".
    Given I am a logged in user with the "administrator" user
    When I open the "Leads" screen
    Then the "Invoiced" stage should hold 0 leads

  Scenario: The board shows no other pipeline
    Fails with: Expected the board to show the pipeline "Partners"
    Given I am a logged in user with the "administrator" user
    When I open the "Leads" screen
    Then the board should show the pipeline "Partners"

  Scenario: A lead is not in another stage
    Fails with: Expected the lead to be in the "Won" stage, it is in "Follow Up".
    Given I am a logged in user with the "administrator" user
    When I open the lead "Cedar annual support"
    Then the lead should be in the "Won" stage

  Scenario: A lead does not show another detail
    Fails with: Expected the lead to show "Sales Owner" as "Ada Admin", it shows "Sam Sales".
    Given I am a logged in user with the "administrator" user
    When I open the lead "Cedar annual support"
    Then the lead should show "Sales Owner" as "Ada Admin"

  Scenario: A lead does not list an activity it does not have
    Fails with: Expected the activities to list "Webship test nothing".
    Given I am a logged in user with the "administrator" user
    When I open the lead "Bluefield website refresh"
    Then the activities should list "Webship test nothing"

  Scenario: A planned call is not done
    Fails with: Expected the activity "First call with Lina" to be done, it is still planned.
    Given I am a logged in user with the "administrator" user
    When I open the lead "Bluefield website refresh"
    Then the activity "First call with Lina" should be done

  Scenario: No mail reached an address nobody wrote to
    Fails with: No mail "Webship test never sent" reached "nobody@example.com"
    Given I am a logged in user with the "administrator" user
    Then a mail "Webship test never sent" should reach "nobody@example.com"

  Scenario: The role form has no permission it does not show
    Fails with: The role form has no permission "Invoices".
    Given I am a logged in user with the "administrator" user
    When I open the "New role" screen
    And I tick the permission "Invoices" of the role form

  Scenario: An empty role form has nothing ticked
    Fails with: The permission "Leads" is not ticked.
    Given I am a logged in user with the "administrator" user
    When I open the "New role" screen
    Then the permission "Leads" of the role form should be ticked

  Scenario: The pipeline form lists its own stages
    Fails with: Expected the pipeline form to list the stages "New", "Won", "Lost" in that order
    Given I am a logged in user with the "administrator" user
    When I open the "New pipeline" screen
    Then the pipeline form should list the stages "New, Won, Lost"
