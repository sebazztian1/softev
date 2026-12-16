import { test, expect, state } from './portal.mjs';

test('Kaprodi memilih co-pembimbing dan menerima simulasi email penugasan reviewer/penguji', async ({ page }) => {
  await page.goto('/');
  await page.locator('#login-id').fill('andi.wijaya');
  await page.locator('#login-pw').fill('Demo#2026');
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dashboard Kaprodi');

  await page.locator('header').getByRole('button', { name: 'Plotting Reviewer', exact: true }).click();
  const proposalButton = page.getByRole('button', { name: /^Plot reviewer untuk proposal/ }).first();
  const selectedTitle = (await proposalButton.textContent())?.trim() ?? '';
  await proposalButton.click();
  await expect(page.getByRole('heading', { name: 'Rekomendasi & Plotting Reviewer Proposal' })).toBeVisible();
  await expect(
    proposalButton.locator('xpath=ancestor::tr').locator('xpath=following-sibling::tr[1]'),
  ).toContainText('Rekomendasi & Plotting Reviewer Proposal');
  await expect(page.getByText(/Beban penguji \d+\/\d+/).first()).toBeVisible();

  await page.locator('summary').filter({ hasText: 'Pilih pembimbing dan co-pembimbing' }).click();
  await page.locator('#kap-advisor-co').selectOption('lec-05');
  await page.getByRole('button', { name: 'Simpan pembimbing' }).click();
  await expect(page.getByText('Pembimbing dan co-pembimbing berhasil disimpan')).toBeVisible();
  let saved = await state(page);
  expect(saved.theses.find((item) => item.title === selectedTitle)?.advisor2Id).toBe('lec-05');

  await page.getByRole('button', { name: /^Konfirmasi Reviewer/ }).click();
  saved = await state(page);
  expect(saved.notifications.some((item) =>
    item.targetRole === 'dosen' &&
    item.title.startsWith('Simulasi Email Penugasan Reviewer:'),
  )).toBe(true);

  await page.getByRole('button', { name: 'Plotting Penguji TA', exact: true }).click();
  const taButton = page.getByRole('button', { name: /^Plot penguji TA untuk/ }).first();
  await taButton.click();
  await expect(page.getByRole('heading', { name: 'Rekomendasi & Plotting Penguji Tugas Akhir' })).toBeVisible();
  await expect(
    taButton.locator('xpath=ancestor::tr').locator('xpath=following-sibling::tr[1]'),
  ).toContainText('Rekomendasi & Plotting Penguji Tugas Akhir');
  await page.getByRole('button', { name: /^Konfirmasi Penguji TA/ }).click();
  saved = await state(page);
  expect(saved.notifications.some((item) =>
    item.targetRole === 'dosen' &&
    item.title.startsWith('Simulasi Email Penugasan Penguji TA:'),
  )).toBe(true);
});

test('Hasil sidang yang diisi dosen pembimbing masuk sebagai notifikasi Kaprodi', async ({ page }) => {
  await page.goto('/');
  await page.locator('#login-id').fill('hendra.wijaya');
  await page.locator('#login-pw').fill('Demo#2026');
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dashboard Dosen Pembimbing');

  await page.locator('header').getByRole('button', { name: 'Sidang Proposal', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sidang Proposal & Rekapitulasi');
  await page.getByRole('button', { name: 'Tulis Hasil', exact: true }).first().click();
  await page.locator('#def-notes').fill('Catatan hasil sidang dari pembimbing untuk Kaprodi.');
  await page.getByRole('button', { name: 'Simpan Hasil Sidang', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const saved = await state(page);
  expect(saved.notifications.some((item) =>
    item.targetRole === 'kaprodi' &&
    item.title === 'Hasil Sidang Direview' &&
    item.message.includes('Catatan hasil sidang dari pembimbing untuk Kaprodi.'),
  )).toBe(true);
});

test('Kaprodi dapat mengakses fitur Dosen secara langsung dari navigasi gabungan', async ({ page }) => {
  await page.goto('/');
  await page.locator('#login-id').fill('andi.wijaya');
  await page.locator('#login-pw').fill('Demo#2026');
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dashboard Kaprodi');

  await page.locator('header').getByRole('button', { name: 'Tulis Review', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tulis Review & Verifikasi Revisi');

  await page.locator('header').getByRole('button', { name: 'Sidang Proposal', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sidang Proposal & Rekapitulasi');

  await page.locator('header').getByRole('button', { name: 'Rekomendasi Judul', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rekomendasi Judul Proposal');

  await page.locator('header').getByRole('button', { name: 'Kalender Jadwal', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kalender & Ketersediaan Jadwal Dosen');
});
