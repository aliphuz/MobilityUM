import { test, expect } from '@playwright/test';
import { daysFromNow, loginAs, mockApi } from './helpers';

const longActivity = 'Opening ceremony, welcome address by the Dean of the Graduate School of Informatics, and guided laboratory tour with student ambassadors from the host university';
const slot = (id, extra = {}) => ({
  id, slotDate: daysFromNow(3), startTime: '09:00:00', endTime: '11:30:00', activityTitle: 'Campus tour',
  venueName: 'Kyoto University', latitude: 35.02624, longitude: 135.78083, radiusMeters: 1000, displayOrder: 0, ...extra,
});

for (const [name, width, height] of [['desktop', 1280, 900], ['phone', 375, 780]]) {
  test(`schedule table shows long activity and venue text in full on ${name}`, async ({ page }) => {
    let saved = null;
    await page.setViewportSize({ width, height });
    await mockApi(page, {
      'GET /auth/tutorial': { seen: true },
      'GET /programs': [{ id: 'p1', name: 'Kyoto Summer', hostUniversity: 'Kyoto University', destinationCountry: 'Japan', durationType: 'ShortTerm', quota: 20, applicationDeadline: daysFromNow(30) }],
      'GET /programs/p1/students': { totalAccepted: 0, program: { id: 'p1', name: 'Kyoto Summer', hostUniversity: 'Kyoto University', destinationCountry: 'Japan', durationType: 'ShortTerm', quota: 20 }, students: [] },
      'GET /programs/p1/tentative': [
        slot('s1', { activityTitle: longActivity, venueName: 'Clock Tower Centennial Hall, Yoshida Campus, Kyoto University, Yoshida-honmachi, Sakyo Ward' }),
        slot('s2'), slot('s3', { latitude: null, longitude: null }),
      ],
      'PUT /programs/p1/tentative': (request) => { saved = request.postDataJSON().slots; return { body: saved }; },
    });
    await loginAs(page, { role: 'TdhepAdmin' });
    await page.goto('/admin/programs');
    await page.getByText('Kyoto Summer').first().click();

    const activity = page.getByLabel('Row 1 activity');
    await expect(activity).toHaveValue(longActivity);
    for (const field of [activity, page.getByLabel('Row 1 venue')]) {
      const size = await field.evaluate((e) => ({ hidden: e.scrollHeight - e.clientHeight, width: e.clientWidth }));
      expect(size.hidden).toBeLessThanOrEqual(1);
      expect(size.width).toBeGreaterThan(180);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBe(0);
    if (process.env.SHOTS) {
      await activity.scrollIntoViewIfNeeded();
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${process.env.SHOTS}/schedule-${name}.png`, fullPage: true });
    }

    await page.getByLabel('Row 2 activity').fill('Museum visit\nand lunch');
    await page.getByLabel('Row 2 radius in metres').fill('500');
    await page.getByRole('button', { name: 'Publish schedule' }).click();
    await expect(page.getByText(/Schedule published/)).toBeVisible();
    expect(saved[0]).toMatchObject({ activityTitle: longActivity, startTime: '09:00:00', latitude: 35.02624 });
    expect(saved[1]).toMatchObject({ activityTitle: 'Museum visit and lunch', radiusMeters: 500 });
    expect(saved[2].latitude).toBeNull();
  });
}
