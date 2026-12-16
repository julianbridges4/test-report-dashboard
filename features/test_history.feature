@ui
Feature: Follow a test across runs
  As a developer
  I want to see how a single test has behaved over time
  So that I can tell a new regression from a flaky test

  Background:
    Given the results store is empty
    And I have uploaded "flaky_run_1.xml" with label "run 1"
    And I have uploaded "flaky_run_2.xml" with label "run 2"
    And I have uploaded "flaky_run_3.xml" with label "run 3"
    And I have uploaded "flaky_run_4.xml" with label "run 4"

  Scenario: Open a test's history from a run
    When I open the test explorer for "run 4"
    And I open the history of the test "rejects expired session"
    Then I am on the test history page for "LoginTests::rejects expired session"

  Scenario: Statuses are shown across runs in chronological order
    When I open the test history for "LoginTests::rejects expired session"
    Then the status strip shows, from oldest to newest:
      | run   | status |
      | run 1 | passed |
      | run 2 | failed |
      | run 3 | passed |
      | run 4 | failed |

  Scenario: Pass rate and last failure are summarised
    When I open the test history for "LoginTests::rejects expired session"
    Then I see a pass rate of "50%"
    And I see 4 runs seen
    And the last failure is in "run 4"

  Scenario: A test that keeps flipping is flagged as flaky
    When I open the test history for "LoginTests::rejects expired session"
    Then I see the "Flaky" badge

  Scenario: A consistently passing test is not flagged
    When I open the test history for "LoginTests::accepts valid credentials"
    Then I see a pass rate of "100%"
    And I do not see the "Flaky" badge

  Scenario: Runs without the test are left out
    Given I have uploaded "second_module.xml" with label "search only"
    When I open the test history for "LoginTests::rejects expired session"
    Then I see 4 runs seen
    And the status strip does not include "search only"

  Scenario: Navigate from history back to a run
    When I open the test history for "LoginTests::rejects expired session"
    And I click the entry for "run 2"
    Then I am on the run detail page for "run 2"
