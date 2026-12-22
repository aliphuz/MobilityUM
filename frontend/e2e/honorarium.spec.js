import { test, expect } from '@playwright/test';
import { loginAs } from './helpers';

test.describe('Honorarium Tab', () => {
  const commonSetup = async (page, honorariumData) => {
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
          assignedRole: 'Leader',
          tShirtSize: 'L',
          isCompleted: true,
        }),
      });
    });

    await page.route('**/api/applications/app-1/honorarium', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(honorariumData),
      });
    });

    await loginAs(page, { role: 'Student' });
    await page.goto('/student/applications/app-1/post-approval');
    await page.getByRole('tab', { name: 'Honorarium Claim' }).click();
  };

  test('Rejected status displays admin reviewRemark and re-enables upload dropzone', async ({ page }) => {
    const remark = 'Flight invoice and tax breakdown missing. Please re-upload complete consolidated PDF.';
    await commonSetup(page, {
      applicationId: 'app-1',
      status: 'Rejected',
      reviewRemark: remark,
      consolidatedPdfBlobUrl: 'https://fakeblob.test/claim.pdf',
    });

    // 1. Verify Rejected error alert and reviewRemark
    await expect(page.getByText('Honorarium Claim Rejected')).toBeVisible();
    await expect(page.getByText(remark)).toBeVisible();

    // 2. Verify PDF upload dropzone is rendered and enabled
    await expect(page.getByText('Select Consolidated Claim PDF')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Resubmit Honorarium Claim' })).toBeVisible();

    // Dropzone lock message should NOT be present
    await expect(page.getByText('You can upload another PDF only if TDHEP rejects this claim.')).not.toBeVisible();
  });

  test('PendingBendahariApproval status locks uploads and hides upload dropzone', async ({ page }) => {
    await commonSetup(page, {
      applicationId: 'app-1',
      status: 'PendingBendahariApproval',
      consolidatedPdfBlobUrl: 'https://fakeblob.test/claim.pdf',
    });

    // 1. Verify status alert
    await expect(page.getByText('Verified by TDHEP. Pending final disbursement from Bendahari UM.')).toBeVisible();

    // 2. Verify lock message is displayed and dropzone is hidden
    await expect(page.getByText('You can upload another PDF only if TDHEP rejects this claim.')).toBeVisible();
    await expect(page.getByText('Select Consolidated Claim PDF')).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Submit Honorarium Claim' })).toBeDisabled();
  });

  test('Succeeded status locks uploads and displays disbursement confirmation', async ({ page }) => {
    await commonSetup(page, {
      applicationId: 'app-1',
      status: 'Succeeded',
      reviewedAt: new Date().toISOString(),
      reviewedByActorName: 'TDHEP Officer',
      consolidatedPdfBlobUrl: 'https://fakeblob.test/claim.pdf',
    });

    // 1. Verify Succeeded alert
    await expect(page.getByText('Honorarium Claim Succeeded')).toBeVisible();
    await expect(page.getByText('Your claim has been disbursed.')).toBeVisible();

    // 2. Verify uploads remain locked
    await expect(page.getByText('You can upload another PDF only if TDHEP rejects this claim.')).toBeVisible();
    await expect(page.getByText('Select Consolidated Claim PDF')).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Submit Honorarium Claim' })).toBeDisabled();
  });
});
