import { appendFileSync } from 'node:fs';
import type { FullResult, Reporter, TestCase } from '@playwright/test/reporter';

/**
 * Lists the tests that failed first and passed on their retry (CI allows one), so a flaky test
 * is never hidden by a green run: printed at the end, and on GitHub Actions also a warning
 * annotation on the run and a section in the job summary.
 */
export default class RetryReporter implements Reporter {
  private readonly tests: TestCase[] = [];

  onTestEnd(test: TestCase): void {
    if (!this.tests.includes(test)) this.tests.push(test);
  }

  onEnd(result: FullResult): void {
    const flaky = this.tests.filter((test) => test.outcome() === 'flaky');
    if (flaky.length === 0) return;
    const names = flaky.map(
      (test) => `${test.parent.project()?.name ?? ''} › ${test.titlePath().slice(2).join(' › ')}`,
    );
    console.log(`\nPassed only on retry (${flaky.length}), status ${result.status}:`);
    for (const name of names) console.log(`  - ${name}`);
    if (process.env.GITHUB_ACTIONS) {
      for (const [index, test] of flaky.entries()) {
        const file = test.location.file.slice(test.location.file.indexOf('apps/web/'));
        console.log(
          `::warning file=${file},line=${test.location.line}::Passed only on retry: ${names[index]}`,
        );
      }
      if (process.env.GITHUB_STEP_SUMMARY) {
        const lines = [
          '### Browser tests that passed only on retry',
          '',
          ...names.map((name) => `- ${name}`),
          '',
        ];
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
      }
    }
  }

  printsToStdio(): boolean {
    return false;
  }
}
