@ui
Feature: Inspect failures in a run
  As a developer
  I want to find and understand the failing tests in a run quickly
  So that I can fix them

  Background:
    Given the results store is empty
    And I have uploaded "mixed_results.xml" with label "build 2"

  Scenario: Failures are listed first on the run page
    When I open the run detail page for "build 2"
    Then the failures section lists:
      | test                    | suite         | status |
      | charges saved card      | CheckoutTests | error  |
      | applies discount code   | CheckoutTests | failed |
      | rejects expired session | LoginTests    | failed |

  Scenario: A run with no failures says so
    Given I have uploaded "all_passing.xml" with label "green build"
    When I open the run detail page for "green build"
    Then I see the message "All tests passed"

  Scenario: Errors are distinguished from failures
    When I open the run detail page for "build 2"
    Then the test "charges saved card" is marked "Error"
    And the test "applies discount code" is marked "Failed"

  Scenario: Expand a failure to see its message and stack trace
    When I open the test explorer for "build 2"
    And I expand the test "applies discount code"
    Then I see the failure message "expected total 90 but was 100"
    And I see a stack trace containing "CheckoutTests.java"

  Scenario: Filter tests by status
    When I open the test explorer for "build 2"
    And I filter by status "Skipped"
    Then I see 1 test in the explorer
    And the URL contains "status=skipped"

  Scenario: Filter tests by suite
    When I open the test explorer for "build 2"
    And I filter by suite "LoginTests"
    Then every test in the explorer belongs to the suite "LoginTests"

  Scenario: Search tests by name
    When I open the test explorer for "build 2"
    And I search for "discount"
    Then I see 1 test in the explorer
    And I see the test "applies discount code"

  Scenario: Filters survive a page reload
    When I open the test explorer for "build 2"
    And I filter by status "Failed"
    And I reload the page
    Then the status filter "Failed" is still selected
    And I see 2 tests in the explorer
