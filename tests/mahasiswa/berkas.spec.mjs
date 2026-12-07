import { aktif, buka, expect, fixture, masuk, pdf, pratinjau, state, test, unduh, bukaDataProposal } from './portal.mjs';

const rows = page => page.locator('main tbody tr');
const action = (row, name) => row.getByRole('button', { name, exact: true });
const searchTab = 'Cari Proposal & TA';

test.beforeEach(async ({ page }) => { await masuk(page); });

test('33. Semua berkas pribadi dan pedoman dapat dipratinjau dan diunduh sesuai ukuran', async ({ page }) => {
  const data = await state(page);
  const files = [...aktif(data).submissions, ...data.templates];
  await buka(page, 'Download Proposal');
  await expect(rows(page)).toHaveCount(files.length);
  for (const [index, item] of files.entries()) {
    const row = rows(page).nth(index);
    const download = await unduh(page, action(row, 'Unduh'));
    const preview = await pratinjau(page, action(row, 'Pratinjau'));
    expect(download.name).toBe(item.fileName);
    expect(preview.name).toBe(download.name);
    expect(preview.bytes.equals(download.bytes)).toBe(true);
    await expect(row.getByTitle(`${download.bytes.length.toLocaleString('id-ID')} byte`)).toBeVisible();
    if (item.id === 'tpl-01') expect(download.bytes.equals(pdf)).toBe(true);
  }
});

test('34. Unggahan proposal tersimpan utuh setelah muat ulang dan riwayat lama tetap tersedia', async ({ page }) => {
  const oldThesis = aktif(await state(page));
  const uploaded = Buffer.concat([pdf, Buffer.from('\r\n')]);
  const name = 'pengajuan-mahasiswa.pdf';
  await buka(page, 'Upload Proposal');
  await bukaDataProposal(page, name, uploaded);
  await page.getByRole('radio', { name: 'Judul Baru', exact: true }).check();
  await page.getByLabel('Bidang Minat').selectOption({ index: 1 });
  await page.getByLabel('Judul Tugas Akhir').fill('Pengujian penyimpanan berkas proposal');
  await action(page, 'Computer Vision').click();
  const advisor = page.locator('#prop-adv1 option:enabled:not([value=""])').first();
  await page.locator('#prop-adv1').selectOption(await advisor.getAttribute('value'));
  await page.getByRole('checkbox').check();
  await action(page, 'Kirim proposal').click();
  await expect(page.getByRole('heading', { name: 'Proposal berhasil diunggah' })).toBeVisible();
  await page.reload();
  await buka(page, 'Download Proposal');
  const row = rows(page).filter({ hasText: name });
  for (const download of [
    await unduh(page, action(row, 'Unduh')),
    await pratinjau(page, action(row, 'Pratinjau')),
  ]) {
    expect(download.name).toBe(name);
    expect(download.bytes.equals(uploaded)).toBe(true);
  }
  await page.getByLabel('Riwayat pengajuan').selectOption(oldThesis.id);
  await expect(row).toHaveCount(0);
  for (const submission of oldThesis.submissions) {
    await expect(rows(page).filter({ hasText: submission.fileName })).toBeVisible();
  }
});

test('35. Hasil awal arsip menampilkan identitas dan judul tanpa IPK', async ({ page }) => {
  const { archive } = await state(page);
  await buka(page, searchTab);
  await expect(page.locator('main th')).toHaveText([
    'NRP', 'Nama', 'Judul', 'Pembimbing', 'Co-Pembimbing', 'Periode', 'Download',
  ]);
  await expect(page.locator('main input[type=checkbox]')).toHaveCount(0);
  await expect(page.getByText(`${archive.length} dokumen ditemukan`)).toBeVisible();
  await expect(rows(page)).toHaveCount(Math.min(archive.length, 5));
  const firstRow = rows(page).first();
  await expect(firstRow.getByRole('cell')).toHaveCount(7);
  await expect(firstRow).toContainText(archive[0].studentName);
  await expect(firstRow).toContainText(archive[0].title);
  await expect(firstRow).not.toContainText(archive[0].ipk.toFixed(2));
});

test('36. NRP, nama, judul, pembimbing, jenis dan seluruh tag menyaring arsip', async ({ page }) => {
  const { archive } = await state(page);
  const first = archive[0];
  await buka(page, searchTab);
  const query = page.getByLabel('Cari dalam arsip');
  for (const value of [first.studentNim, first.studentName.toLowerCase(), first.title]) {
    await query.fill(value);
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText(first.studentNim);
  }
  await query.fill('');
  for (const advisor of [first.advisor1Name, first.advisor2Name]) {
    await page.locator('#archive-adv').selectOption(advisor);
    const matching = archive.filter(item => [item.advisor1Name, item.advisor2Name].includes(advisor));
    await expect(page.getByText(`${matching.length} dokumen ditemukan`)).toBeVisible();
  }
  await page.locator('#archive-type').selectOption(first.type);
  await action(page, 'Filter lanjutan').click();
  for (const tag of first.tags) await action(page, tag).click();
  const matching = archive.filter(item => [item.advisor1Name, item.advisor2Name].includes(first.advisor2Name)
    && item.type === first.type && first.tags.every(tag => item.tags.includes(tag)));
  await expect(rows(page).locator('td:first-child')).toHaveText(matching.slice(0, 5).map(item => item.studentNim));
  await query.fill('kata-yang-tidak-tercantum');
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByText(/Tidak ditemukan dokumen/)).toBeVisible();
});

test('37. Jumlah baris, lompat halaman dan batas nomor halaman konsisten', async ({ page }) => {
  const { archive } = await state(page);
  await buka(page, searchTab);
  const jump = page.locator('#jump-page');
  const last = Math.ceil(archive.length / 5);
  await jump.fill(String(last));
  await expect(rows(page).locator('td:first-child')).toHaveText(archive.slice((last - 1) * 5).map(item => item.studentNim));
  await jump.fill('999');
  await expect(jump).toHaveValue(String(last));
  await jump.fill('0');
  await expect(jump).toHaveValue('1');
  for (const size of [10, 25, 5]) {
    await page.locator('#show-entries').selectOption(String(size));
    await expect(rows(page)).toHaveCount(Math.min(size, archive.length));
    await expect(jump).toHaveValue('1');
  }
});

test('Kolom arsip mengurutkan seluruh hasil sebelum pembagian halaman', async ({ page }) => {
  await fixture(page, data => {
    [data.archive[0].studentNim, data.archive[1].studentNim] = ['10', '2'];
  }, 'cari-proposal');
  const { archive } = await state(page);
  const columns = [
    ['NRP', 'studentNim'], ['Nama', 'studentName'], ['Judul', 'title'],
    ['Pembimbing', 'advisor1Name'], ['Co-Pembimbing', 'advisor2Name'], ['Periode', 'semester'],
  ];
  const periods = ['Gasal 2024/2025', 'Genap 2024/2025', 'Gasal 2025/2026', 'Genap 2025/2026'];
  const compareText = new Intl.Collator('id-ID', { numeric: true, sensitivity: 'base' }).compare;
  await page.getByLabel('Halaman', { exact: true }).fill('2');
  for (const [label, key] of columns) {
    const header = page.getByRole('columnheader', { name: label, exact: true });
    const sortButton = header.getByRole('button');
    const compare = (a, b) => key === 'semester'
      ? periods.indexOf(a.semester) - periods.indexOf(b.semester)
      : compareText(a[key], b[key]);
    for (const direction of ['ascending', 'descending']) {
      if (direction === 'ascending') await sortButton.click();
      else await sortButton.press('Space');
      await expect(header).toHaveAttribute('aria-sort', direction);
      await expect(page.locator('th[aria-sort]')).toHaveCount(1);
      await expect(page.getByLabel('Halaman', { exact: true })).toHaveValue('1');
      const sorted = [...archive].sort((a, b) => direction === 'ascending' ? compare(a, b) : compare(b, a));
      await expect(rows(page).locator('td:first-child')).toHaveText(sorted.slice(0, 5).map(entry => entry.studentNim));
    }
  }
  const semester = periods[1];
  await action(page, 'Filter lanjutan').click();
  await page.getByLabel('Periode semester').selectOption(semester);
  await expect(rows(page).locator('td:nth-child(6)')).toHaveText(archive.filter(entry => entry.semester === semester).map(() => semester));
  await expect(page.getByRole('columnheader', { name: 'Periode', exact: true })).toHaveAttribute('aria-sort', 'descending');
});

test('38. Detail arsip memuat abstrak dan menawarkan PDF yang sama dengan unduhan langsung', async ({ page }) => {
  const { archive: [first] } = await state(page);
  await buka(page, searchTab);
  const row = rows(page).first();
  await action(row, 'Detail').click();
  const detail = page.getByRole('dialog', { name: 'Detail Dokumen Arsip' });
  await expect(detail).toContainText(first.title);
  await expect(detail).toContainText(first.abstract);
  await expect(detail).toContainText(first.studentName);
  await expect(detail).not.toContainText(/\bIPK\b/i);
  await expect(detail).not.toContainText(first.ipk.toFixed(2));
  await expect(detail).not.toContainText('Periode & Perpanjangan');
  await expect(detail).toContainText(first.semester);
  const preview = await pratinjau(page, action(detail, 'Pratinjau Dokumen PDF'));
  const direct = await unduh(page, action(row, 'Unduh'));
  expect(preview.bytes.equals(direct.bytes)).toBe(true);
  expect(preview.name).toBe(direct.name);
  expect(direct.name).toContain(first.studentNim);
  const documentText = direct.bytes.toString('latin1');
  expect(documentText).toContain(`Penulis: ${first.studentName}`);
  expect(documentText).not.toMatch(/\bIPK\b/i);
  expect(documentText).not.toContain(first.ipk.toFixed(2));
  expect(documentText).not.toContain('Perpanjangan:');
});

test('39. Periode, jurusan dan abstrak membatasi hasil tanpa filter perpanjangan', async ({ page }) => {
  await fixture(page, data => {
    data.archive[0].programStudi = data.accounts.mahasiswa.department;
    data.archive[0].isExtension = true;
  }, 'cari-proposal');
  const { archive } = await state(page);
  const first = archive[0];
  await action(page, 'Filter lanjutan').click();
  const program = page.getByLabel('Jurusan / program studi');
  await program.selectOption('Belum tercatat');
  await expect(rows(page).filter({ hasText: first.studentNim })).toHaveCount(0);
  await expect(page.getByText(`${archive.length - 1} dokumen ditemukan`)).toBeVisible();
  await program.selectOption(first.programStudi);
  await page.getByLabel('Periode semester').selectOption(first.semester);
  await expect(page.getByLabel('Perpanjangan', { exact: true })).toHaveCount(0);
  await page.getByLabel('Cari dalam arsip').fill(first.abstract);
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText(first.studentNim);
  await page.getByLabel('Periode semester').selectOption(archive.find(item => item.semester !== first.semester).semester);
  await expect(rows(page)).toHaveCount(0);
  await action(page, 'Hapus semua filter').click();
  await expect(page.getByText(`${archive.length} dokumen ditemukan`)).toBeVisible();
});
