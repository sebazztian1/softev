# Panduan desain Portal Tugas Akhir ISTTS

Gunakan panduan ini saat membuat halaman mahasiswa, dosen, kaprodi, atau dekan. Mulai dari tugas yang harus diselesaikan pengguna. Pada halaman unggah, misalnya, mahasiswa perlu mengetahui berkas yang diminta, batas waktunya, dan tindakan berikutnya.

![Perbandingan layout formulir pada rework awal di lebar 1280 px. Formulir mengikuti garis kiri navigasi dan indikator langkah berada di sebelah kanan.](docs/perbandingan-form-proposal.png)

Untuk contoh pada lebar 375 px, lihat bagaimana informasi penilai dan lampiran tersusun dalam satu kolom di [hasil sidang dalam mode gelap](docs/hasil-sidang-seluler-gelap.png).

## Warna dan tipografi

Sumber nilai warna, font, radius, dan jarak ada di [src/index.css](src/index.css). Gunakan nama token Tailwind di JSX. Preferensi warna perangkat mengaktifkan tema gelap melalui `prefers-color-scheme`.

| Kebutuhan | Kelas | Terang | Gelap |
| --- | --- | --- | --- |
| Latar ruang kerja | `bg-canvas` | `#F8FAFC` | `#101722` |
| Panel dan formulir | `bg-surface` | `#FFFFFF` | `#182230` |
| Header tabel dan permukaan sekunder | `bg-surface-subtle` | `#F1F5F9` | `#202E40` |
| Judul dan isi utama | `text-ink` | `#0B1C30` | `#F0F1F2` |
| Keterangan dan label kolom | `text-ink-secondary` | `#475569` | `#C2CEDD` |
| Metadata berpenekanan rendah | `text-ink-muted` | `#526176` | `#A3A8B1` |
| Tombol utama | `bg-navy text-on-accent` | Navy ISTTS, teks putih | Biru muda, teks navy gelap |
| Garis pemisah | `border-border` | `#E2E8F0` | Biru abu-abu dengan opasitas 19% |

Teks menggunakan font sistem sans. Pakai `headline-lg` untuk satu judul halaman, `headline-md` atau `headline-sm` untuk judul bagian, `body-base` untuk isi, dan `label-md` untuk label. Pakai `font-mono` pada NRP/NIDN, ID pengajuan, dan ukuran berkas. Nama orang, judul karya, dan catatan dosen memakai sans.

Untuk status, gunakan [StatusBadge](src/components/ui/StatusBadge.tsx). Label tertulis tetap memberi arti ketika warna sulit dibedakan. Token `success`, `warning`, `danger`, dan `info` masing-masing memiliki pasangan `-soft` untuk latar dan `-border` untuk garis.

Geist mendokumentasikan penggunaan warna yang berbeda untuk permukaan, interaksi, garis, dan teks. Portal memakai pembagian fungsi itu dengan palet kampus. [Referensi token warna Geist](https://vercel.com/geist/colors)

## Garis kiri dan proporsi

| Lebar viewport | Gutter ruang kerja per sisi | Padding horizontal panel |
| --- | ---: | ---: |
| Di bawah 640 px | 16 px | 16 px |
| 640–1023 px | 24 px | 24 px |
| 1024–1535 px | 40 px | 24 px |
| Mulai 1536 px | 64 px | 24 px |

- Shell menyediakan satu `workspace-gutter`. Mulai judul halaman dari garis kiri shell. Formulir boleh memiliki lebar baca maksimum dan tetap merapat ke kiri.
- Gunakan CSS Grid untuk panel berdampingan. Pilih `items-stretch` bila keduanya setara. Untuk petunjuk langkah yang lebih pendek dari formulir, pakai `self-start` dan `sticky` pada layar lebar. Sisakan ruang di atasnya untuk navigasi.
- Gunakan `--panel-inset` untuk judul panel, isi, dan toolbar di dalam panel. Letakkan tabel langsung di dalam panel melalui pembungkus gulir. Jika pembungkus juga diberi padding, sisi tabel akan bergeser dua kali.
- Grid turun menjadi satu kolom saat judul atau kontrol mulai terdesak. Beri kolom isi `minmax(0,1fr)` serta `min-w-0` agar teks panjang bisa membungkus. Gunakan ruang kosong sesuai kebutuhan isi.

## Pola panel dan tabel

Contoh ini dapat ditempatkan di komponen React yang menerima daftar berkas. Nama dan versi berasal dari data pengajuan.

```tsx
function DaftarBerkas({ berkas }: { berkas: { id: string; nama: string; versi: string }[] }) {
  return (
    <section aria-labelledby="berkas-title" className="min-w-0 overflow-hidden rounded-lg border border-border bg-surface">
      <h2 id="berkas-title" className="headline-sm border-b border-border px-[var(--panel-inset)] py-4">
        Berkas pengajuan
      </h2>
      {berkas.length ? (
        <div className="overflow-x-auto">
          <table aria-labelledby="berkas-title" className="w-full text-left text-sm">
            <thead className="bg-surface-subtle text-ink-secondary">
              <tr>
                <th scope="col" className="px-[var(--panel-inset)] py-2">Nama berkas</th>
                <th scope="col" className="px-[var(--panel-inset)] py-2 text-right">Versi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {berkas.map(item => (
                <tr key={item.id}>
                  <td className="px-[var(--panel-inset)] py-3">{item.nama}</td>
                  <td className="px-[var(--panel-inset)] py-3 text-right">{item.versi}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="px-[var(--panel-inset)] py-4 text-sm text-ink-secondary">Belum ada berkas.</p>}
    </section>
  );
}
```

Ratakan angka dan tindakan di kolom terakhir ke sisi yang sama dengan headernya. Untuk baris berisi komentar panjang, ikuti [hasil sidang](src/pages/mahasiswa/HasilSidangPage.tsx). Pada ponsel, identitas penilai, komentar, dan lampiran tersusun vertikal. Untuk matriks yang perlu dibandingkan antarkolom, pertahankan tabel dan batasi gulir horizontal di dalam pembungkusnya.

## Terapkan per halaman

| Halaman | Isi yang dibaca lebih dahulu | Contoh implementasi |
| --- | --- | --- |
| Unggah proposal | Judul sejajar dengan halaman mahasiswa lain. Formulir dipusatkan hingga lebar maksimum 1120 px dan tombol unduh berada di tepi kanan area halaman | [Formulir proposal](src/pages/mahasiswa/UploadProposalPage.tsx) |
| Dashboard mahasiswa | Status pengajuan dan satu tindakan berikutnya, diikuti tenggat, berkas, dan catatan | [Dashboard mahasiswa](src/pages/mahasiswa/MahasiswaDashboard.tsx) |
| Revisi | Permintaan perbaikan, tenggat, formulir, dan berkas yang sudah dikirim | [Unggah revisi](src/pages/mahasiswa/UploadRevisiPage.tsx) |
| Dosen dan kaprodi | Pekerjaan yang menunggu, antrean pengajuan, lalu informasi periode atau beban kerja | [Dashboard dosen](src/pages/dosen/DosenDashboard.tsx) · [Dashboard kaprodi](src/pages/kaprodi/KaprodiDashboard.tsx) |
| Masuk | Panel login dan akun simulasi dipusatkan, tersusun berdampingan di desktop dan bertumpuk di ponsel | [Login](src/pages/LoginPage.tsx) |

Gunakan `btn-primary` untuk tindakan utama, `btn-secondary` untuk alternatif, dan kontrol teks untuk tindakan berulang di baris tabel. Pilih kata kerja yang menjelaskan hasilnya, misalnya “Kirim proposal” atau “Unduh berkas”. Tampilkan indikator penyimpanan, hasil pemeriksaan, atau persentase hanya ketika aplikasi memang memiliki keadaan tersebut.

## Formulir dan umpan balik

- Pasangkan label dengan input melalui `htmlFor` dan `id`. Tautkan pesan kesalahan ke kontrol terkait. Jelaskan cara memperbaiki kesalahan, termasuk format PDF atau batas ukuran yang berlaku.
- Gunakan [FileDropzone](src/components/ui/FileDropzone.tsx) untuk klik, Enter, Space, dan seret-lepas. Nama serta ukuran berkas muncul setelah pemilihan. Konfirmasi hapus menyebut berkas yang akan dilepas.
- Saat memuat data atau modul, gunakan skeleton selama permintaan berjalan. Gunakan `role="status"` atau `aria-live="polite"` untuk kemajuan, serta `role="alert"` untuk kesalahan. Pastikan tindakan ganda terkunci saat pengiriman berlangsung.
- Untuk hasil kosong, tulis apa yang kosong dan tampilkan tindakan bila tersedia. Gunakan [Modal](src/components/ui/Modal.tsx) untuk dialog portal agar fokus keyboard kembali ke pemicu saat ditutup.
- Gunakan radius 6 px untuk kontrol dan 8 px untuk panel. Pisahkan permukaan dengan border 1 px. Transisi singkat memberi umpan balik pada kontrol dan menghormati `prefers-reduced-motion`.

## Pemeriksaan sebelum menggabungkan perubahan

1. Jalankan `npm run dev`. Periksa 375, 768, dan 1280 px dalam tema terang dan gelap. Buka setidaknya halaman dengan tabel padat, formulir yang panjang, dan akun dengan data kosong.
2. Di DevTools, bandingkan posisi awal teks judul panel, header kolom pertama, dan baris pertama. Ketiganya harus segaris. Periksa pula sisi akhir header dan aksi terakhir, tinggi kedua panel yang berdampingan, serta tepi konten terhadap navigasi.
3. Periksa kontras pada latar yang benar-benar terlihat. Target WCAG AA untuk teks biasa minimal 4,5:1 dan teks besar minimal 3:1. Uji juga badge, hover, pesan kesalahan, serta fokus pada tombol dan input di kedua tema.
4. Telusuri formulir hanya dengan keyboard. Coba unggahan valid, format salah, ukuran berlebih, batal hapus, dan konfirmasi hapus. Cek apakah fokus kembali ke lokasi yang dapat digunakan.
5. Jalankan `npm run test:mahasiswa` untuk build produksi dan regresi alur mahasiswa. Untuk halaman dosen, kaprodi, atau dekan yang diubah, masuk melalui akun simulasi peran tersebut dan periksa tindakan terkait.
