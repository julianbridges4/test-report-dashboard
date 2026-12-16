@ui
Feature: Browse run history
  As a developer
  I want to see every run I have uploaded
  So that I can spot trends and open any past run

  Background:
    Given the results store is empty

  Scenario: Empty history guides the user to upload
    When I open the run history page
    Then I see the message "No runs yet"
    And I see a link to the upload page

  Scenario: Runs are listed newest first with their totals
    Given I have uploaded "all_passing.xml" with label "build 1"
    And I have uploaded "mixed_results.xml" with label "build 2"
    When I open the run history page
    Then the run history shows, in order:
      | label   | total | passed | failed | errors | skipped |
      | build 2 | 10    | 6      | 2      | 1      | 1       |
      | build 1 | 5     | 5      | 0      | 0      | 0       |

  Scenario: Pass rate is shown for each run
    Given I have uploaded "mixed_results.xml" with label "build 2"
    When I open the run history page
    Then the run "build 2" shows a pass rate of "67%"

  Scenario: Trend chart reflects the stored runs
    Given I have uploaded "all_passing.xml" with label "build 1"
    And I have uploaded "mixed_results.xml" with label "build 2"
    When I open the run history page
    Then the trend chart has 2 runs
    And the trend chart shows 3 failing tests for "build 2"

  Scenario: Open a run from the history
    Given I have uploaded "mixed_results.xml" with label "build 2"
    When I open the run history page
    And I click the run "build 2"
    Then I am on the run detail page for "build 2"

  Scenario: History is kept across many uploads and paginated
    Given I have uploaded "all_passing.xml" 25 times
    When I open the run history page
    Then I see 20 runs in the run history
    And I see "1–20 of 25"
    When I go to the next page of runs
    Then I see 5 runs in the run history

  Scenario: The original XML of a past run can be downloaded
    Given I have uploaded "mixed_results.xml" with label "build 2"
    When I open the run detail page for "build 2"
    And I download the raw report "mixed_results.xml"
    Then the downloaded file is identical to the fixture "mixed_results.xml"
