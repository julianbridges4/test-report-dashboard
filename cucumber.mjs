// Cucumber.js configuration. Run with `npm run test:features` (see package.json:
// node loads TypeScript through tsx and resolves @trd/shared from source).
// Feature files default to features/**/*.feature; paths given on the command
// line (one feature, or file:line) narrow the run.
export default {
  import: ['features/support/**/*.ts', 'features/step_definitions/**/*.ts'],
  format: ['progress-bar', 'html:reports/cucumber-report.html'],
  // Undefined or pending steps fail the run.
  strict: true,
};
