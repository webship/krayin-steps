@settings
Feature: The settings: pipelines, users, roles, groups, attributes and web forms
  A scenario makes its own pipeline, role, group, attribute or web form, named "Webship test ...", and removes it at
  its end. The accounts and their roles are only read: a scenario never creates or deletes a user.

  Background:
    Given I am a logged in user with the "administrator" user

  Scenario: The users list shows the accounts with their roles
    When I open the "Users" screen
    Then the list should show 3 rows
    And the row "Sam Sales" should show "sales@example.com"
    And the row "Mina Manager" should show "manager@example.com"
    When I open the "Roles" screen
    Then the list should show the row "Sales Manager"
    When I open the "Groups" screen
    Then the row "Sales Team" should show "The sales people."

  Scenario: A pipeline with a stage of its own shows on the board
    Given the "Pipelines" list has no row "Webship test pipeline"
    When I open the "New pipeline" screen
    And I fill in the record form with:
      | Name | Webship test pipeline |
    And I add the stage "Qualified" with the probability "40" to the pipeline form
    Then the pipeline form should list the stages "New, Qualified, Won, Lost"
    When I save the form with "Save Pipeline"
    Then I should see the notice "Pipeline created successfully."
    When I open the "Leads" screen
    And I switch the board to the pipeline "Webship test pipeline"
    Then the board should show the pipeline "Webship test pipeline"
    And the "Qualified" stage should hold 0 leads
    When I open the "Pipelines" screen
    And I search the list for "Webship test pipeline"
    And I delete the row "Webship test pipeline"
    Then the list should not show the row "Webship test pipeline"

  Scenario: A role with some permissions, and a group
    Given the "Roles" list has no row "Webship test role"
    And the "Groups" list has no row "Webship test group"
    When I open the "New role" screen
    And I fill in the record form with:
      | Name        | Webship test role        |
      | Description | Reads leads and contacts |
    And I tick the permission "Leads > View" of the role form
    And I tick the permission "Contacts > Persons > View" of the role form
    Then the permission "Leads > Delete" of the role form should not be ticked
    When I save the form with "Save Role"
    Then I should see the notice "Role created successfully."
    When I search the list for "Webship test role"
    And I edit the row "Webship test role"
    Then the permission "Leads > View" of the role form should be ticked
    And the permission "Settings" of the role form should not be ticked
    When I open the "Roles" screen
    And I search the list for "Webship test role"
    And I delete the row "Webship test role"
    Then the list should not show the row "Webship test role"
    When I open the "Groups" screen
    And I press "Create Group"
    And I fill in the record form with:
      | Name        | Webship test group   |
      | Description | A group for the test |
    And I save the form with "Save Group"
    Then I should see the notice "Group created successfully."
    When I search the list for "Webship test group"
    And I delete the row "Webship test group"
    Then the list should not show the row "Webship test group"

  Scenario: An attribute of the leads shows on the new-lead form
    Given the "Attributes" list has no row "Webship test budget"
    When I open the "New attribute" screen
    And I fill in the record form with:
      | Name        | Webship test budget |
      | Code        | webship_test_budget |
      | Type        | Text                |
      | Entity Type | Leads               |
    And I save the form with "Save Attribute"
    Then I should see the notice "Attribute created successfully."
    When I open the "New lead" screen
    Then I should see "Webship test budget"
    When I open the "Attributes" screen
    And I search the list for "Webship test budget"
    And I delete the row "Webship test budget"
    Then the list should not show the row "Webship test budget"

  Scenario: A web form refuses what is missing and thanks the visitor
    Given the "Web forms" list has no row "Webship test form"
    And the "Persons" list has no row "Webship test visitor"
    When I open the "New web form" screen
    And I fill in the record form with:
      | Create Webform      | Webship test form |
      | Submit Button Label | Send              |
    And I fill in "submit_success_content" with "Thank you."
    And I save the form with "Save Webform"
    Then I should see the notice "Webform created successfully."
    When I open the public page of the web form "Webship test form"
    And I send the web form with "Send"
    Then the "Name" field should show the error "The Name field is required"
    And the "Emails" field should show the error "The Emails field is required"
    When I fill in the record form with:
      | Name   | Webship test visitor        |
      | Emails | webship.visitor@example.com |
    And I send the web form with "Send"
    Then the web form should answer "Thank you."
    When I open the "Persons" screen
    And I search the list for "Webship test visitor"
    And I delete the row "Webship test visitor"
    And I open the "Web forms" screen
    And I search the list for "Webship test form"
    And I delete the row "Webship test form"
    Then the list should not show the row "Webship test form"
