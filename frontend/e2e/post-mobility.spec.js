import { test, expect } from '@playwright/test';
import { loginAs } from './helpers';

test.describe('Post-Mobility Tab', () => {
  const setupStudentRole = async (page, assignedRole) => {
    await page.route('**/api/applications', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 'app-1',
            programId: 'prog-1',
            programName: 'Global Mobility Program 2026',
            destinationCountry: 'Japan',
            status: 'Approved',
          },
        ]),
      });
    });

    await page.route('**/api/applications/app-1/checklist', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'chk-1',
          applicationId: 'app-1',
          assignedRole: assignedRole,
          tShirtSize: 'M',
          isCompleted: true,
        }),
      });
    });

    await page.route('**/api/applications/app-1/honorarium', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          applicationId: 'app-1',
          status: 'NotSubmitted',
        }),
      });
    });

    await page.route('**/api/post-mobility/programs/prog-1/report', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          programId: 'prog-1',
          programName: 'Global Mobility Program 2026',
        }),
      });
    });

    await loginAs(page, { role: 'Student' });
    await page.goto('/student/applications/app-1/post-approval');
    await page.getByRole('tab', { name: 'Post-Mobility' }).click();
  };

  test('renders upload dropzone when student is Cohort Leader', async ({ page }) => {
    await setupStudentRole(page, 'Leader');

    // 1. Verify Leader sees the upload dropzone and action button
    await expect(page.getByRole('heading', { name: 'Final Group Experience Report' })).toBeVisible();
    await expect(page.getByText('Select Final Group Experience Report PDF')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Upload Group Report' })).toBeVisible();

    // 2. Info restriction alert should NOT be visible
    await expect(
      page.getByText('The final group report must be uploaded by the assigned Cohort Leader.')
    ).not.toBeVisible();
  });

  test('hides upload dropzone and displays restriction alert when student is not Cohort Leader', async ({ page }) => {
    await setupStudentRole(page, 'Member');

    // 1. Verify regular member sees the restriction notice
    await expect(
      page.getByText('The final group report must be uploaded by the assigned Cohort Leader.')
    ).toBeVisible();

    // 2. Dropzone and upload button should NOT be rendered
    await expect(page.getByText('Select Final Group Experience Report PDF')).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Upload Group Report' })).not.toBeVisible();
  });
});
