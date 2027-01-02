import { test, expect } from '@playwright/test';
import { loginAs } from './helpers';

test.describe('Daily Check-In Tab', () => {
  test('mocks geolocation & Nominatim, auto-populates location, enables submission', async ({ page, context }) => {
    // 1. Mock Geolocation & Grant Permission
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 3.1209, longitude: 101.6538 });

    // 2. Mock OpenStreetMap Nominatim reverse geocode API
    await page.route('https://nominatim.openstreetmap.org/reverse*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          address: {
            city: 'Kuala Lumpur',
            country: 'Malaysia',
          },
          display_name: 'Kuala Lumpur, Malaysia',
        }),
      });
    });

    // 3. Mock Backend APIs
    await page.route('**/api/applications', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 'app-1',
            programId: 'prog-1',
            programName: 'Global Mobility Program 2026',
            destinationCountry: 'Malaysia',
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
          assignedRole: 'Leader',
          tShirtSize: 'M',
          isCompleted: false,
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

    await page.route('**/api/tracking/applications/app-1/checkins', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      });
    });

    let submittedCheckIn = null;
    await page.route('**/api/tracking/applications/app-1/checkin', async (route) => {
      submittedCheckIn = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'checkin-1',
          applicationId: 'app-1',
          currentLocation: submittedCheckIn.currentLocation,
          latitude: submittedCheckIn.latitude,
          longitude: submittedCheckIn.longitude,
          statusNote: submittedCheckIn.statusNote,
          timestamp: new Date().toISOString(),
        }),
      });
    });

    // 4. Authenticate & Navigate
    await loginAs(page, { role: 'Student' });
    await page.goto('/student/applications/app-1/post-approval');

    // 5. Switch to Daily Check-In Tab
    await page.getByRole('tab', { name: 'Daily Check-In' }).click();

    // 6. Verify initial state: Location is empty and Submit button is disabled
    const locationInput = page.getByLabel('Current Location');
    await expect(locationInput).toHaveValue('');
    const submitBtn = page.getByRole('button', { name: 'Submit Check-In' });
    await expect(submitBtn).toBeDisabled();

    // 7. Click "Get My Location"
    await page.getByRole('button', { name: 'Get My Location' }).click();

    // 8. Verify Location is auto-populated and coordinates are displayed
    await expect(locationInput).toHaveValue('Kuala Lumpur, Malaysia');
    await expect(page.getByText('Coordinates: 3.12090, 101.65380')).toBeVisible();

    // 9. Verify Submit button is now enabled
    await expect(submitBtn).toBeEnabled();

    // 10. Fill optional note and submit check-in
    await page.getByLabel('Notes (optional)').fill('Landed safely in Kuala Lumpur');
    await submitBtn.click();

    // 11. Verify success alert
    await expect(page.getByText('Daily check-in submitted.')).toBeVisible();
    expect(submittedCheckIn).toMatchObject({
      currentLocation: 'Kuala Lumpur, Malaysia',
      latitude: 3.1209,
      longitude: 101.6538,
      statusNote: 'Landed safely in Kuala Lumpur',
    });
  });
});
