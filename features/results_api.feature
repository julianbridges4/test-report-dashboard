@api
Feature: Results API
  As a tool author or CI pipeline
  I want to upload and read test results over HTTP
  So that I can integrate the dashboard with other systems

  Background:
    Given the results store is empty

  Scenario: Upload a report
    When I POST the file "mixed_results.xml" to "/api/runs" with label "ci-123"
    Then the response status is 201
    And the response has a "Location" header pointing to the new run
    And the response JSON contains:
      | field   | value  |
      | label   | ci-123 |
      | tests   | 10     |
      | passed  | 6      |
      | failed  | 2      |
      | errors  | 1      |
      | skipped | 1      |

  Scenario: Upload several files as one run
    When I POST the files "mixed_results.xml" and "second_module.xml" to "/api/runs"
    Then the response status is 201
    And the response JSON field "tests" is 13
    And the response JSON field "reportCount" is 2

  Scenario Outline: Reject bad uploads
    When I POST the file "<file>" to "/api/runs"
    Then the response status is <status>
    And the response error code is "<code>"
    And no run has been stored

    Examples:
      | file          | status | code          |
      | malformed.xml | 400    | MALFORMED_XML |
      | not_junit.xml | 422    | NOT_JUNIT     |
      | not_xml.txt   | 400    | MALFORMED_XML |

  Scenario: Reject an upload with no files
    When I POST an empty multipart form to "/api/runs"
    Then the response status is 400
    And the response error code is "NO_FILES"

  Scenario: List runs newest first
    Given I have uploaded "all_passing.xml" with label "build 1"
    And I have uploaded "mixed_results.xml" with label "build 2"
    When I GET "/api/runs"
    Then the response status is 200
    And the response JSON field "total" is 2
    And the run labels are, in order: "build 2", "build 1"

  Scenario: Paginate the run list
    Given I have uploaded "all_passing.xml" 3 times
    When I GET "/api/runs?limit=2&offset=2"
    Then the response JSON field "total" is 3
    And the response JSON "items" has 1 entry

  Scenario: Get run detail with suites
    Given I have uploaded "mixed_results.xml" with label "build 2"
    When I GET the detail of run "build 2"
    Then the response status is 200
    And the run has the suites "CheckoutTests" and "LoginTests"
    And the run has 1 raw report named "mixed_results.xml"

  Scenario: Run detail flags a file that an earlier run already holds
    Given I have uploaded "mixed_results.xml" with label "build 1"
    And I have uploaded "mixed_results.xml" with label "build 2"
    When I GET the detail of run "build 2"
    Then the response status is 200
    And the response JSON contains:
      | field                          | value             |
      | reports.0.duplicateOf.runLabel | build 1           |
      | reports.0.duplicateOf.filename | mixed_results.xml |
    When I GET the detail of run "build 1"
    Then the response JSON contains:
      | field                 | value |
      | reports.0.duplicateOf | null  |

  Scenario: Filter a run's tests by status
    Given I have uploaded "mixed_results.xml" with label "build 2"
    When I GET the tests of run "build 2" with query "status=failed,error"
    Then the response status is 200
    And the response JSON "items" has 3 entries
    And every returned test has a status of "failed" or "error"
    And every returned test has a failure message

  Scenario: Raw XML comes back byte-for-byte
    Given I have uploaded "mixed_results.xml" with label "build 2"
    When I GET the raw report "mixed_results.xml" of run "build 2"
    Then the response status is 200
    And the response content type is "application/xml"
    And the response body is identical to the fixture "mixed_results.xml"

  Scenario: Get a test's history
    Given I have uploaded "flaky_run_1.xml" with label "run 1"
    And I have uploaded "flaky_run_2.xml" with label "run 2"
    When I GET "/api/tests/history?testKey=LoginTests::rejects expired session"
    Then the response status is 200
    And the response JSON "entries" has 2 entries
    And the response JSON field "stats.passRate" is 0.5

  Scenario Outline: Unknown resources return 404
    When I GET "<path>"
    Then the response status is 404
    And the response error code is "NOT_FOUND"

    Examples:
      | path                                    |
      | /api/runs/does-not-exist                |
      | /api/runs/does-not-exist/tests          |
      | /api/tests/history?testKey=No::such     |

  Scenario: Invalid query parameters are rejected
    When I GET "/api/runs?limit=1000"
    Then the response status is 400
    And the response error code is "VALIDATION_ERROR"

  Scenario: Health check
    When I GET "/api/health"
    Then the response status is 200
    And the response JSON field "status" is "ok"

  Scenario: Interactive API docs are published
    When I GET "/api/docs"
    Then the response status is 200
    And the response content type is "text/html"

  Scenario: OpenAPI document is published
    When I GET "/api/openapi.json"
    Then the response status is 200
    And the OpenAPI document describes the paths:
      | path                    |
      | /api/runs               |
      | /api/runs/{runId}       |
      | /api/runs/{runId}/tests |
      | /api/runs/{runId}/raw   |
      | /api/tests/history      |
