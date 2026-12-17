@ui
Feature: Upload JUnit results
  As a developer
  I want to upload the JUnit XML produced by my test runs
  So that the results are stored and I can explore them in the dashboard

  Background:
    Given the results store is empty
    And I am on the upload page

  Scenario: Upload a valid report and see its summary
    When I select the file "mixed_results.xml"
    And I submit the upload
    Then I am taken to the run detail page for the new run
    And I see the run totals:
      | total | passed | failed | errors | skipped |
      | 10    | 6      | 2      | 1      | 1       |

  Scenario: Upload several files as one run
    When I select the files "mixed_results.xml" and "second_module.xml"
    And I submit the upload
    Then I am taken to the run detail page for the new run
    And I see the run totals:
      | total | passed | failed | errors | skipped |
      | 13    | 8      | 3      | 1      | 1       |
    And I see the suites "CheckoutTests", "LoginTests" and "SearchTests"

  Scenario: Give the run a label
    When I select the file "all_passing.xml"
    And I enter the label "nightly #42"
    And I submit the upload
    Then the run detail page shows the label "nightly #42"

  Scenario: Accept a report whose root is a single testsuite
    When I select the file "single_testsuite_root.xml"
    And I submit the upload
    Then I am taken to the run detail page for the new run

  Scenario: Flatten nested test suites
    When I select the file "nested_suites.xml"
    And I submit the upload
    Then I see a suite named "Outer / Inner"

  Scenario Outline: Reject invalid files with a clear message
    When I select the file "<file>"
    And I submit the upload
    Then I stay on the upload page
    And I see the error "<message>" for the file "<file>"
    And no run has been stored

    Examples:
      | file          | message                                                                                                            |
      | malformed.xml | is not well-formed XML: Unclosed tags 'testsuites', 'testsuite', 'testcase': the file ends before they are closed. |
      | not_junit.xml | is not a JUnit report                                                                                              |
      | not_xml.txt   | is not well-formed XML                                                                                             |

  Scenario: Reject the whole upload when one of several files is invalid
    When I select the files "mixed_results.xml" and "malformed.xml"
    And I submit the upload
    Then I see the error "is not well-formed XML" for the file "malformed.xml"
    And no run has been stored

  Scenario: Submitting without a file is not possible
    Then the upload button is disabled

  Scenario: Uploading the same file twice keeps both runs
    Given I have uploaded "mixed_results.xml"
    When I open the upload page
    And I select the file "mixed_results.xml"
    And I submit the upload
    And I open the run history page
    Then I see 2 runs in the run history

  Scenario: A file that an earlier run already holds is flagged
    Given I have uploaded "mixed_results.xml" with label "nightly #1"
    When I open the upload page
    And I select the files "mixed_results.xml" and "second_module.xml"
    And I submit the upload
    Then I am taken to the run detail page for the new run
    And the duplicate note says "1 of 2 files were uploaded before."
    And the duplicate note says "mixed_results.xml was already uploaded in nightly #1."
    When I follow the duplicate note to "nightly #1"
    Then I am on the run detail page for "nightly #1"
    And there is no duplicate note
