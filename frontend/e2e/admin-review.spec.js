import { test, expect } from '@playwright/test';
import { loginAs } from './helpers';

test.describe('TDHEP Admin Review', () => {
  test('enforces review remark when Rejected is selected', async ({ page }) => {
    // 1. Mock Programs API
    await page.route('**/api/programs', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 'prog-1',
            name: 'Japan Student Mobility 2026',
          },
        ]),
      });
    });

    // 2. Mock Checklist Matrix API
    await page.route('**/api/programs/prog-1/checklist-matrix', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            applicationId: 'app-1',
            studentId: 'student-1',
            studentName: 'Ahmad Albab',
            studentEmail: 'ahmad@siswa.um.edu.my',
            matricNumber: 'U2001234',
            assignedRole: 'Leader',
            tShirtSize: 'L',
            hasSignedLou: true,
            hasOutboundFlight: true,
            hasReturnFlight: true,
            hasInsurance: true,
            hasUmGlobeForm: true,
            isCompleted: true,
            honorariumStatus: 'Submitted',
            honorariumClaimId: 'claim-100',
            honorariumPdfBlobUrl: 'https://fakeblob.test/ahmad-claim.pdf',
          },
        ]),
      });
    });

    // 3. Mock Review Submission Endpoint
    let reviewSubmittedData = null;
    await page.route('**/api/honorarium/claim-100/review', async (route) => {
      reviewSubmittedData = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'Claim status updated to Rejected.',
          claimId: 'claim-100',
          status: 'Rejected',
          reviewRemark: reviewSubmittedData.reviewRemark,
          reviewedAt: new Date().toISOString(),
        }),
      });
    });

    // 4. Authenticate as TdhepAdmin and Navigate
    await loginAs(page, { role: 'TdhepAdmin', name: 'TDHEP Reviewer' });
    await page.goto('/admin/post-approval');

    // 5. Locate student in matrix table and click "Review"
    await expect(page.getByText('Ahmad Albab')).toBeVisible();
    await page.getByRole('button', { name: 'Review' }).click();

    // 6. Verify Review Dialog is open
    await expect(page.getByText('Honorarium Claim Review: Ahmad Albab')).toBeVisible();

    // 7. Select "Reject Claim" radio
    await page.getByLabel('Reject Claim').check();

    // 8. Attempt submission with empty remark
    await page.getByRole('button', { name: 'Confirm Decision' }).click();

    // 9. Verify error validation is enforced
    await expect(page.getByText('A review remark is required when rejecting a claim.')).toBeVisible();
    expect(reviewSubmittedData).toBeNull();

    // 10. Enter rejection remark and submit
    const remark = 'Flight booking receipt does not display the student matriculation name or payment breakdown.';
    await page.getByLabel('Rejection Remark *').fill(remark);
    await page.getByRole('button', { name: 'Confirm Decision' }).click();

    // 11. Verify review request payload
    expect(reviewSubmittedData).toMatchObject({
      status: 'Rejected',
      reviewRemark: remark,
    });

    // 12. Verify dialog closes and toast appears
    await expect(page.getByText('Honorarium Claim Review: Ahmad Albab')).not.toBeVisible();
    await expect(page.getByText('Claim successfully updated to Rejected.')).toBeVisible();
  });
});
