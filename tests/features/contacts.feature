@contacts
Feature: Persons, organizations, products and quotes
  A scenario makes its own records, named "Webship test ...", and removes them at its end. The made-up records of the
  build are only read.

  Background:
    Given I am a logged in user with the "administrator" user

  Scenario: The lists show the made-up records
    When I open the "Persons" screen
    Then the list should show 3 rows
    And the row "Omar Vale" should show "Cedar Works"
    When I search the list for "Lina"
    Then the list should show 1 row
    And the list should show the row "Lina Hart"
    And the list should not show the row "Omar Vale"
    When I open the "Organizations" screen
    Then the list should show the row "Bluefield Trading"
    When I open the "Products" screen
    Then the row "Starter Plan" should show "WS-START"

  Scenario: A person is made, refused twice, changed and removed
    Given the "Persons" list has no row "Webship test person"
    When I open the "New person" screen
    And I fill in the record form with:
      | Name | Webship test person |
    And I save the form with "Save Person"
    Then the "Emails" field should show the error "The Emails field is required"
    When I fill in the record form with:
      | Emails       | lina.hart@example.com |
      | Organization | Cedar Works           |
    And I save the form with "Save Person"
    Then the "Emails" field should show the error "The value has already been taken."
    When I fill in the record form with:
      | Emails    | webship.test.person@example.com |
      | Job Title | Buyer                           |
    And I save the form with "Save Person"
    Then I should see the notice "Person created successfully."
    When I search the list for "Webship test person"
    Then the row "Webship test person" should show "Cedar Works"
    When I edit the row "Webship test person"
    Then the "Job Title" field should hold "Buyer"
    When I fill in the record form with:
      | Job Title | Director |
    And I save the form with "Save Person"
    Then I should see the notice "Person updated successfully."
    When I search the list for "Webship test person"
    And I delete the row "Webship test person"
    Then the list should not show the row "Webship test person"

  Scenario: An organization and a product are made and removed
    Given the "Organizations" list has no row "Webship test organization"
    And the "Products" list has no row "Webship test product"
    When I open the "New organization" screen
    And I fill in the record form with:
      | Name | Webship test organization |
    And I save the form with "Save Organization"
    Then I should see the notice "Organization created successfully."
    When I search the list for "Webship test organization"
    And I delete the row "Webship test organization"
    Then the list should not show the row "Webship test organization"
    When I open the "New product" screen
    And I fill in the record form with:
      | Name     | Webship test product |
      | SKU      | WS-TEST              |
      | Price    | 25                   |
      | Quantity | 10                   |
    And I save the form with "Save Products"
    Then I should see the notice "Product created successfully."
    When I search the list for "Webship test product"
    Then the row "Webship test product" should show "WS-TEST"
    When I delete the row "Webship test product"
    Then the list should not show the row "Webship test product"

  Scenario: A quote for a person with a product
    Given the "Quotes" list has no row "Webship test quote"
    When I create the quote "Webship test quote" for the person "Lina Hart" with 3 of the product "Starter Plan"
    Then I should see the notice "Quote created successfully."
    When I search the list for "Webship test quote"
    Then the row "Webship test quote" should show "Lina Hart"
    And the row "Webship test quote" should show "$147.00"
    When I delete the row "Webship test quote"
    Then the list should not show the row "Webship test quote"
