import { test, expect } from '@playwright/test';
import { daysFromNow, loginAs, mockApi, pdfFile } from './helpers';

const readyProfile = {
  advisorEmail: 'advisor@um.edu.my', advisorStatus: 'Accepted',
  passportUploaded: true, passportOcrConfirmed: true, passportNumber: 'A12345678',
  passportNationality: 'MYS', passportExpiry: daysFromNow(2000),
  passportOcrData: { firstName: 'Aliff', lastName: 'Ahmad', documentNumber: 'A12345678', nationality: 'MYS', sex: 'M', dateOfBirth: '2003-05-01T00:00:00', expiryDate: daysFromNow(2000) },
};
const program = (id, name, extra = {}) => ({
  id, name, hostUniversity: 'Kyoto University', destinationCountry: 'Japan',
  durationType: 'ShortTerm', quota: 20, applicationDeadline: daysFromNow(30), ...extra,
});
const application = (extra = {}) => ({
  id: 'app-1', programId: 'p1', programName: 'Kyoto Summer', destinationCountry: 'Japan',
  durationType: 'ShortTerm', status: 'Pending_TDHEP', submittedAt: daysFromNow(-1), ...extra,
});
const seen = { 'GET /auth/tutorial': { seen: true } };

test.describe('Programs', () => {
  test('Apply becomes a disabled Applied button, and closed programs cannot be applied to', async ({ page }) => {
    const applications = [];
    await mockApi(page, {
      ...seen,
      'GET /profile': readyProfile,
      'GET /programs': [program('p1', 'Kyoto Summer'), program('p2', 'Seoul Winter', { applicationDeadline: daysFromNow(-3) })],
      'GET /applications': () => ({ body: applications }),
      'POST /applications': () => { applications.push(application()); return { body: applications[0] }; },
    });
    await loginAs(page);
    await page.goto('/student/programs');

    await expect(page.getByRole('button', { name: 'Applications closed for Seoul Winter' })).toBeDisabled();
    await page.getByRole('button', { name: 'Apply to Kyoto Summer' }).click();

    const applied = page.getByRole('button', { name: 'Applied to Kyoto Summer' });
    await expect(applied).toBeDisabled();
    await expect(applied).toHaveText('Applied');
    await page.reload();
    await expect(applied).toBeDisabled();
    await page.getByRole('link', { name: 'View application status' }).click();
    await expect(page).toHaveURL(/student\/applications/);
    await expect(page.locator('main')).not.toContainText('_');
  });

  test('explains why the student cannot apply yet, and shows the server reason', async ({ page }) => {
    await mockApi(page, {
      ...seen,
      'GET /profile': { ...readyProfile, passportOcrConfirmed: false },
      'GET /programs': [program('p1', 'Kyoto Summer')],
      'GET /applications': [],
      'POST /applications': () => ({ status: 400, body: { message: 'Please confirm your passport details first.' } }),
    });
    await loginAs(page);
    await page.goto('/student/programs');
    await expect(page.getByText('Review your passport details before applying')).toBeVisible();
    await page.getByRole('button', { name: 'Apply to Kyoto Summer' }).click();
    await expect(page.getByText('Please confirm your passport details first.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Apply to Kyoto Summer' })).toBeEnabled();
  });
});

test('an approved application has a filled button that opens the hub', async ({ page }) => {
  await mockApi(page, {
    ...seen,
    'GET /applications': [application({ status: 'Approved' })],
    'GET /applications/app-1/checklist': {},
    'GET /applications/app-1/honorarium': { status: 'NotSubmitted' },
  });
  await loginAs(page);
  await page.goto('/student/applications');
  const open = page.getByRole('button', { name: /open post-approval hub/i }).or(page.getByRole('link', { name: /open post-approval hub/i }));
  await expect(open).toHaveClass(/MuiButton-contained/);
  await open.click();
  await expect(page.getByRole('heading', { name: 'Post-approval hub' })).toBeVisible();
});

test.describe('Passport', () => {
  test('rejects a file that is not a passport and keeps the form closed', async ({ page }) => {
    const message = 'This file does not appear to be a passport.';
    const calls = await mockApi(page, {
      ...seen, 'GET /profile': { advisorEmail: 'a@um.edu.my' },
      'POST /profile/passport': () => ({ status: 422, body: { code: 'DOCUMENT_MISMATCH', message } }),
    });
    await loginAs(page);
    await page.goto('/student/profile');
    const card = page.getByRole('region', { name: 'Passport' });
    const upload = card.getByRole('button', { name: 'Upload passport' });

    // Caught in the browser: wrong type, then empty file. Neither reaches the server.
    await card.locator('input[type=file]').setInputFiles({ name: 'passport.docx', mimeType: 'application/msword', buffer: Buffer.from('x') });
    await expect(card.getByText(/file type is not supported/)).toBeVisible();
    await expect(upload).toBeDisabled();
    await card.locator('input[type=file]').setInputFiles({ name: 'passport.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(0) });
    await expect(card.getByText(/file is empty/)).toBeVisible();
    expect(calls).not.toContain('POST /profile/passport');

    await card.locator('input[type=file]').setInputFiles(pdfFile('receipt.pdf'));
    await upload.click();
    await expect(card.getByText(message)).toBeVisible();
    await expect(page.getByRole('form', { name: 'Confirm your passport details' })).toHaveCount(0);
  });

  test('every passport field must be completed before saving', async ({ page }) => {
    let profile = { ...readyProfile, passportOcrConfirmed: false, passportNumber: null, passportNationality: null, passportExpiry: null, passportOcrData: {} };
    let saved = null;
    await mockApi(page, {
      ...seen,
      'GET /profile': () => ({ body: profile }),
      'PUT /profile/passport': (request) => { saved = request.postDataJSON(); profile = readyProfile; return { body: {} }; },
    });
    await loginAs(page);
    await page.goto('/student/profile');
    const form = page.getByRole('form', { name: 'Confirm your passport details' });
    const save = form.getByRole('button', { name: 'Save passport details' });
    await save.click();
    for (const message of ['First name', 'Last name', 'Passport number', 'Nationality', 'Date of birth', 'Expiry date', 'Sex']) {
      await expect(form.getByText(`${message} is required.`)).toBeVisible();
    }
    expect(saved).toBeNull();

    await form.getByLabel('First name').fill('   ');
    await form.getByLabel('Last name').fill('Ahmad');
    await form.getByLabel('Passport number').fill('A-1');
    await form.getByLabel('Nationality').fill('Malaysian');
    await form.getByLabel('Date of birth').fill('2003-05-01');
    await form.getByLabel('Expiry date').fill('2020-01-01');
    await form.getByLabel('Sex').click();
    await page.getByRole('option', { name: 'Female' }).click();
    await save.click();
    await expect(form.getByText('First name is required.')).toBeVisible();
    await expect(form.getByText(/6 to 12 letters and digits/)).toBeVisible();
    await expect(form.getByText(/This passport has expired/)).toBeVisible();
    expect(saved).toBeNull();

    await form.getByLabel('First name').fill('Aliff');
    await form.getByLabel('Passport number').fill('A12345678');
    await form.getByLabel('Expiry date').fill('2035-01-01');
    await save.click();
    await expect(page.getByText('Passport details saved.')).toBeVisible();
    expect(saved).toMatchObject({ firstName: 'Aliff', lastName: 'Ahmad', passportNumber: 'A12345678', passportNationality: 'Malaysian', sex: 'F' });
    await expect(form).toHaveCount(0);
  });
});

test('a wrong checklist document asks for a new upload, and the right one is then accepted', async ({ page }) => {
  const message = 'This looks like a flight ticket, not a Letter of Undertaking. Please upload the correct document.';
  const checklist = {};
  let attempts = 0;
  await mockApi(page, {
    ...seen,
    'GET /applications': [application({ status: 'Approved' })],
    'GET /applications/app-1/checklist': () => ({ body: checklist }),
    'GET /applications/app-1/honorarium': { status: 'NotSubmitted' },
    'POST /applications/app-1/checklist/upload': () => {
      attempts += 1;
      if (attempts === 1) return { status: 422, body: { code: 'DOCUMENT_MISMATCH', message } };
      checklist.signedLouBlobUrl = 'https://files.test/lou.pdf';
      return { body: {} };
    },
  });
  await loginAs(page);
  await page.goto('/student/applications/app-1/post-approval');
  for (const name of ['Letter of Undertaking', 'Departure flight ticket', 'Return flight ticket', 'Travel insurance', 'UMGlobe Mobility Form']) {
    await expect(page.getByRole('region', { name })).toContainText('Required');
  }
  const lou = page.getByRole('region', { name: 'Letter of Undertaking' });
  await lou.locator('input[type=file]').setInputFiles(pdfFile('ticket.pdf'));
  await expect(lou.getByText(message)).toBeVisible();
  await expect(lou).toContainText('Required');

  await lou.locator('input[type=file]').setInputFiles(pdfFile('ticket.pdf'));
  await expect(lou).toContainText('Verified');
  await expect(lou.getByText(message)).toHaveCount(0);
  await expect(page.getByText('Required documents (1 of 5 uploaded)')).toBeVisible();
});

test.describe('Guided tour', () => {
  const setup = async (page, hasSeen) => {
    const state = { seen: hasSeen };
    await mockApi(page, {
      'GET /auth/tutorial': () => ({ body: { seen: state.seen } }),
      'POST /auth/tutorial/seen': () => { state.seen = true; return { body: {} }; },
      'GET /profile': readyProfile, 'GET /programs': [program('p1', 'Kyoto Summer')], 'GET /applications': [],
    });
    await loginAs(page);
    await page.goto('/student/programs');
    return state;
  };

  test('opens once, can be skipped and replayed to the end', async ({ page }) => {
    const state = await setup(page, false);
    const tour = page.getByRole('dialog');
    await expect(tour).toContainText('Welcome to MobilityUM');
    await expect.poll(() => state.seen).toBe(true);
    await tour.getByRole('button', { name: 'Skip tour' }).click();
    await expect(tour).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole('button', { name: 'Apply to Kyoto Summer' })).toBeVisible();
    await expect(tour).toHaveCount(0);

    await page.getByRole('button', { name: 'Guided tour' }).click();
    await tour.getByRole('button', { name: 'Start tour' }).click();
    await expect(tour).toContainText('Step 2 of 6');
    await expect(page).toHaveURL(/student\/profile/);
    for (const step of [3, 4, 5, 6]) {
      await tour.getByRole('button', { name: 'Next' }).click();
      await expect(tour).toContainText(`Step ${step} of 6`);
    }
    await tour.getByRole('button', { name: 'Finish' }).click();
    await expect(tour).toHaveCount(0);
  });

  test('stays closed for a user who has seen it, and Escape closes a replay', async ({ page }) => {
    await setup(page, true);
    await expect(page.getByRole('button', { name: 'Apply to Kyoto Summer' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Guided tour' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});
