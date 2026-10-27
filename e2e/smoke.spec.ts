import { expect, test, type Page } from '@playwright/test';

// Pin "today" to program day 1 (Mon Oct 26 2026) at 10:30 so the test is date-independent.
const START = '/?date=2026-10-26&time=10:30';
const SHOTS = !!process.env.SCREENSHOTS;

async function onboard(page: Page) {
  await page.goto(START);
  await expect(page.getByRole('dialog', { name: 'Welcome to FORGE' })).toBeVisible();
  await page.getByRole('button', { name: 'Let’s forge' }).click();
  await expect(page.getByRole('dialog', { name: 'Welcome to FORGE' })).toBeHidden();
}

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  await page.evaluate(() => {
    document.querySelectorAll<HTMLButtonElement>('button[aria-label="Dismiss"]').forEach((b) => b.click());
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(1400);
  await page.screenshot({ path: `docs/screenshots/${name}.png` });
}

test('first launch lands on Today with the right phase and workout', async ({ page }) => {
  await onboard(page);
  await expect(page.getByText('Block 1 · Week 1 of 10 · Re-adapt')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Workout: Chest + Abs' })).toBeVisible();
  await expect(page.getByText('Shake due by 11:00')).toBeVisible();
});

test('a full workout can be logged quickly, with PRs and rest timer', async ({ page }) => {
  await onboard(page);
  await page.getByRole('button', { name: 'Workout: Chest + Abs' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start workout' }).click();
  await expect(page).toHaveURL(/\/train\/run\//);
  await expect(page.getByRole('button', { name: /^Complete set \d+$/ }).first()).toBeVisible();

  let taps = 2;
  const started = Date.now();
  for (let ex = 0; ex < 6; ex++) {
    await page.waitForTimeout(700);
    const buttons = page.getByRole('button', { name: /^Complete set \d+$/ });
    // Supersets jump between partner exercises, so keep tapping whatever is open on screen.
    for (let guard = 0; guard < 8 && (await buttons.count()) > 0; guard++) {
      await buttons.first().click();
      await page.waitForTimeout(450);
      taps++;
    }
    const skip = page.getByRole('button', { name: 'Skip rest' });
    if (await skip.isVisible()) {
      await expect(page.getByRole('timer')).toBeVisible();
      await skip.click();
    }
    await page.waitForTimeout(900);
    const next = page.getByRole('button', { name: /^Next/ });
    if (
      (await page.getByRole('button', { name: /^Complete set/ }).count()) === 0 &&
      (await next.isVisible())
    ) {
      await next.click();
      taps++;
    }
  }
  const done = await page.evaluate(async () => {
    const { db } = await import('/src/db/db.ts');
    const s = (await db.sessions.toArray())[0];
    return s.sets.filter((x) => !x.isWarmup && x.completed).length;
  });
  expect(done).toBe(20);
  await page.getByRole('button', { name: 'Finish', exact: true }).first().click();
  await page.getByRole('radio', { name: '5 of 5' }).click();
  await page.getByRole('button', { name: 'Save workout' }).click();
  taps += 3;
  await expect(page.getByText('Workout saved')).toBeVisible();
  expect(taps).toBeLessThan(45);
  expect(Date.now() - started).toBeLessThan(180_000);

  // Second session the next Monday: +5 lb on bench → PR celebration.
  await page.goto('/train?start=1&date=2026-11-02&time=10:30');
  await page.getByRole('dialog').getByRole('button', { name: 'Start workout' }).click();
  await page.getByRole('button', { name: 'Increase Set 1 weight' }).click();
  await page.getByRole('button', { name: 'Complete set 1' }).click();
  await expect(page.getByText('NEW PR').first()).toBeVisible();
});

test('logging a weight updates trend and projection; tabs render', async ({ page }) => {
  await onboard(page);
  await shot(page, '01-today');
  await page.getByRole('link', { name: 'Train' }).first().click();
  await expect(page.getByRole('heading', { name: 'Train' })).toBeVisible();
  await shot(page, '02-train');
  await page.getByRole('link', { name: 'Fuel' }).first().click();
  await expect(page.getByRole('heading', { name: 'Fuel' })).toBeVisible();
  await shot(page, '03-fuel');
  await page.getByRole('link', { name: 'Body' }).first().click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Honest projection')).toBeVisible();
  await expect(page.getByText(/At this pace you reach/)).toBeVisible();
  await shot(page, '04-body');
  await page.getByRole('link', { name: 'More' }).first().click();
  await shot(page, '05-more');
  for (const [path, name] of [
    ['/plan', '06-plan'],
    ['/insights', '07-insights'],
    ['/fuel/shakes', '08-shake-lab'],
    ['/recover', '09-recover'],
    ['/health', '10-health'],
    ['/settings', '11-settings'],
  ] as const) {
    await page.goto(`${path}?date=2026-10-26&time=10:30`);
    await expect(page.locator('main h1').first()).toBeVisible();
    await expect(page.getByText('Something broke')).toHaveCount(0);
    await shot(page, name);
  }
});
