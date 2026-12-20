@activities
Feature: Activities and mail of a lead
  A scenario makes its own lead, named "Webship test ...", adds a note, calls, meetings and mail to it, and removes it
  all at its end. Mail of the test site reaches the local mail catcher only.

  Background:
    Given I am a logged in user with the "administrator" user
    And the "Leads list" list has no row "Webship test lead"
    And the "Activities" list has no row "Webship test call"
    And the "Activities" list has no row "Webship test meeting"
    When I create the lead "Webship test lead" for the person "Lina Hart"
    And I open the lead "Webship test lead"

  Scenario: A note, a call and a meeting on a lead
    When I add the note "Webship test note: she asked for a call back"
    Then I should see the notice "Activity created successfully."
    And the "Notes" activities should list "Webship test note: she asked for a call back"
    When I schedule the "Call" activity "Webship test call" from "2027-03-01 10:00" to "2027-03-01 10:30"
    Then the "Calls" activities should list "Webship test call"
    And the activity "Webship test call" should not be done
    When I schedule the "Meeting" activity "Webship test meeting" from "2027-03-02 14:00" to "2027-03-02 15:00" with "Ada Admin"
    Then the "Meetings" activities should list "Webship test meeting"
    And a mail "Webship test meeting" should reach "administrator"
    When I mark the activity "Webship test call" as done
    Then the activity "Webship test call" should be done
    When I open the "Activities" screen
    And I search the list for "Webship test"
    Then the list should show the row "Webship test call"
    And the list should show the row "Webship test meeting"
    When I open the lead "Webship test lead"
    And I delete the activity "Webship test call"
    And I delete the activity "Webship test meeting"
    And I delete the activity "Webship test note: she asked for a call back"
    Then the activities should not list "Webship test call"
    When I remove the mails of this scenario from the mail catcher
    And I open the "Leads list" screen
    And I search the list for "Webship test lead"
    And I delete the row "Webship test lead"

  Scenario: A mail from a lead reaches its contact person
    When I send the mail "Webship test mail" with the text "Here is the plan we talked about."
    Then I should see the notice "Email sent successfully."
    And a mail "Webship test mail" should reach "lina.hart@example.com"
    And the "Emails" activities should list "Webship test mail"
    When I open the "Sent mail" screen
    And I search the list for "Webship test mail"
    Then the list should show the row "Webship test mail"
    When I select the row "Webship test mail"
    And I apply "Moved To Trash" to the selected rows
    Then the list should not show the row "Webship test mail"
    When I open the "Mail trash" screen
    And I search the list for "Webship test mail"
    And I select the row "Webship test mail"
    And I apply "Delete" to the selected rows
    Then the list should not show the row "Webship test mail"
    When I remove the mails of this scenario from the mail catcher
    And I open the "Leads list" screen
    And I search the list for "Webship test lead"
    And I delete the row "Webship test lead"
