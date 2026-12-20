@leads
Feature: Leads on the pipeline board
  A scenario makes its own lead, named "Webship test ...", takes it through the stages and removes it at its end.
  The made-up leads of the build are only read.

  Background:
    Given I am a logged in user with the "administrator" user
    And the "Leads list" list has no row "Webship test lead"

  Scenario: The board shows the made-up leads in their stages
    When I open the "Leads" screen
    Then the board should show the pipeline "Default Pipeline"
    And the "New" stage should hold the lead "Bluefield website refresh"
    And the "Follow Up" stage should hold the lead "Cedar annual support"
    And the "Prospect" stage should hold the lead "Stone consulting"
    And the "Won" stage should hold 0 leads
    When I search the board for "Cedar"
    Then the "Follow Up" stage should hold 1 lead
    And the "New" stage should not hold the lead "Bluefield website refresh"

  Scenario: A new lead moves along the board and is won
    When I create the lead "Webship test lead" for the person "Lina Hart" with:
      | Estimated Lead Value | 1200      |
      | Sales Owner          | Sam Sales |
    Then I should see the notice "Lead created successfully."
    And the "New" stage should hold the lead "Webship test lead"
    When I move the lead "Webship test lead" to the "Follow Up" stage
    Then the "Follow Up" stage should hold the lead "Webship test lead"
    And the "New" stage should not hold the lead "Webship test lead"
    When I move the lead "Webship test lead" to the "Won" stage with the won value "1500"
    Then the "Won" stage should hold the lead "Webship test lead"
    When I open the lead "Webship test lead"
    Then the lead should be in the "Won" stage
    And the lead should show "Estimated Lead Value" as "$1,200.00"
    And the lead should show "Sales Owner" as "Sam Sales"
    When I open the "Leads list" screen
    And I search the list for "Webship test lead"
    And I delete the row "Webship test lead"
    Then the list should not show the row "Webship test lead"

  Scenario: A lead changes stage on its page and is lost
    When I create the lead "Webship test lead" for the person "Omar Vale"
    And I open the lead "Webship test lead"
    Then the lead should be in the "New" stage
    When I change the stage of the lead to "Negotiation"
    Then the lead should be in the "Negotiation" stage
    When I mark the lead as lost with the reason "Chose another offer"
    Then the lead should be in the "Lost" stage
    When I open the "Leads" screen
    Then the "Lost" stage should hold the lead "Webship test lead"
    When I open the "Leads list" screen
    And I search the list for "Webship test lead"
    And I delete the row "Webship test lead"
    Then the list should not show the row "Webship test lead"
