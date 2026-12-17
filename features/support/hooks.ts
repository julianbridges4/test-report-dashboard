import { After, Before, Status } from '@cucumber/cucumber';
import { testEnv } from './env.js';
import type { TestWorld } from './world.js';

/** Empties the database before every scenario (children before parents). */
export async function emptyStore(): Promise<void> {
  const { db } = testEnv();
  await db.testCase.deleteMany();
  await db.suite.deleteMany();
  await db.rawReport.deleteMany();
  await db.run.deleteMany();
}

Before(async function () {
  await emptyStore();
});

Before({ tags: '@ui' }, async function (this: TestWorld) {
  await this.openBrowser();
});

After({ tags: '@ui' }, async function (this: TestWorld, { result }) {
  if (result?.status === Status.FAILED && this.context) {
    const page = this.context.pages()[0];
    if (page) this.attach(await page.screenshot({ fullPage: true }), 'image/png');
  }
  await this.closeBrowser();
});
