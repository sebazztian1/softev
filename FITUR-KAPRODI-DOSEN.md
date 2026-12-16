# Fitur Kaprodi & Dosen Portal Tugas Akhir ISTTS

Dokumentasi implementasi, alur kerja (*workflow*), dan spesifikasi fitur gabungan peran **Ketua Program Studi (Kaprodi)** dan **Dosen** pada Portal Tugas Akhir ISTTS. Portal berjalan sebagai aplikasi frontend dengan data simulasi dan penyimpanan peramban.

## Rujukan

- Spesifikasi PDF 29 halaman tersedia di [Software Evolution (sebastian,tegar,nicho) (1).pdf](Software%20Evolution%20(sebastian,tegar,nicho)%20(1).pdf) (mencakup *Reverse Engineering*, *Alteration*, CDM, dan PDM).
- Tampilan mengikuti palet, tipografi, tombol, garis pembatas, badge status, dan aturan *anti-slop* pada [design(1).md](design(1).md).
- Format dan gaya dokumentasi alur kerja mengikuti [FITUR-MAHASISWA.md](FITUR-MAHASISWA.md).

## Akun dan Peran (Dosen & Kaprodi)

Dalam sistem Portal Tugas Akhir ISTTS, Kaprodi adalah seorang Dosen yang memiliki wewenang struktural pengelolaan Program Studi. Dengan demikian, seluruh kapabilitas akademik Dosen (membimbing, mereview, menguji sidang, merekomendasikan judul, hingga promotor S3) tergabung dengan wewenang administratif Kaprodi.

| Nama | Username | NIDN / ID | Peran & Jabatan | Kata sandi demo |
| --- | --- | --- | --- | --- |
| Ir. Hendra Wijaya, S.Kom., M.Kom. | hendra.wijaya | 0722058501 | Dosen Pembimbing, Reviewer Proposal, Promotor S3, Koordinator Jadwal (`lec-01`) | istts2026 |
| Dr. Rina Kusuma, S.Kom., M.T. | rina.kusuma | 0715048604 | Dosen Penguji, Reviewer Proposal, Koordinator Jadwal (`lec-05`) | istts2026 |
| Dr. Andi Wijaya, S.Kom., M.Kom. | andi.wijaya | - | Ketua Program Studi S1 Informatika (akses cepat login) | Demo#2026 |
| Dr. Ir. Gunawan Santoso, M.T. | gunawan.santoso | 0714088102 | Ketua Program Studi S1 Informatika (`lec-04`) | istts2026 |

Akun `dosen.nonaktif` digunakan untuk menyimulasikan penolakan masuk bagi akun dosen yang tidak aktif dengan pesan menghubungi Departemen IT. Untuk akun Kaprodi `andi.wijaya`, percobaan masuk yang gagal sebanyak 5 kali akan mengunci akun sementara selama 5 menit (`E-AUTH-002`).

## Login, Profil, Navigasi, dan Notifikasi

- **Login**: Masuk menggunakan username, NIDN, atau surel institusi. Tersedia fitur tampilkan/sembunyikan kata sandi, validasi input, dan akses cepat simulasi peran pada halaman login.
- **Sesi & Reset**: Sesi tersimpan setelah memuat ulang halaman. Tombol **Reset Data** pada halaman login mengembalikan seluruh data simulasi ke kondisi awal.
- **Ubah Profil (Dosen & Kaprodi)**: Menampilkan username/NIDN (tetap, tidak dapat diubah) serta formulir untuk memperbarui nama lengkap dan alamat email institusi. Bagian *Informasi Tugas Akhir* dihapus sesuai *Alteration* karena data tersebut dikelola otomatis oleh sistem.
- **Navigasi Gabungan (Top App Bar)**:
  - **Menu Dosen Pembimbing**: `Dashboard`, `Tulis Review`, `Sidang Proposal`, `Rekomendasi Judul`, `Cari Dokumen`, serta menu kontekstual `Promotor S3` dan `Kalender Jadwal` sesuai peran struktural dosen.
  - **Menu Dosen Penguji**: `Dashboard`, `Sidang Proposal`, `Cari Dokumen`, serta `Kalender Jadwal` bila memiliki peran koordinator jadwal.
  - **Menu Kaprodi**: `Dashboard`, `Plotting Reviewer`, `Penjadwalan Sidang`, `Setting Maksimum`, `Laporan`, dan `Cari Dokumen`.
- **Notifikasi Dosen**: Menampilkan jumlah notifikasi belum dibaca. Mengklik notifikasi akan menandai sudah dibaca dan mengarahkan langsung ke halaman terkait, misalnya ke halaman **Tulis Review** untuk proposal baru atau ke tab **Approval Revisi** untuk pemeriksaan revisi mahasiswa.

---

## Bagian I — Alur Kerja Fitur Dosen

### 1. Dashboard Dosen

Menggantikan tampilan lama (*"Saatnya bersantai."*), Dashboard Dosen menampilkan ringkasan beban kerja aktif secara terstruktur:

- Identitas dosen, jabatan struktural aktif, dan periode semester berjalan.
- **Ringkasan Antrean**: Jumlah proposal yang menunggu review, revisi mahasiswa yang menunggu persetujuan (TTD/QR), dan jadwal sidang yang ditugaskan.
- **Daftar Mahasiswa Bimbingan**: Menampilkan mahasiswa bimbingan aktif (pembimbing utama maupun co-pembimbing) dengan pencarian nama/NRP/judul serta filter peran (`Semua`, `Pembimbing Utama`, `Co-Pembimbing`).
- **Tindakan Cepat**: Tautan langsung ke **Tulis Review**, **Sidang Proposal**, **Kalender Jadwal**, dan pratinjau PDF proposal.

### 2. Tulis Review & Approval Revisi (TTD / QR)

Halaman ini memiliki dua alur utama yang dipisahkan melalui tab:

#### A. Alur Tulis Review Proposal

1. Pilih filter **Periode** dan **Status** (`Semua`, `Menunggu Verifikasi`, `Diterima`, `Diperbaiki`, `Perbaikan Bersyarat`, `Ditolak`).
2. Pilih proposal mahasiswa dari daftar untuk membuka panel/modal penilaian.
3. Pratinjau atau unduh berkas PDF proposal mahasiswa langsung dari modal.
4. Pilih salah satu status keputusan (**Diterima**, **Diperbaiki**, **Perbaikan Bersyarat**, atau **Ditolak**).
5. Isi catatan/saran perbaikan yang konstruktif (disarankan ringkas dan tanpa kalimat tanya) serta unggah berkas koreksi PDF opsional jika ada coretan langsung pada dokumen.
6. Simpan hasil review. Sistem mencatat waktu penilaian, memperbarui status evaluasi dosen, dan mengirim notifikasi ke mahasiswa.

#### B. Alur Approval Revisi (TTD Dosen & Scan QR)

1. Buka tab **Approval Revisi** (atau klik langsung dari notifikasi revisi).
2. Pilih metode persetujuan: **TTD Dosen** (persetujuan langsung pada sistem) atau **Scan QR Code** (menggunakan kamera perangkat atau mengunggah gambar QR dari lembar revisi mahasiswa).
3. Saat QR dipindai/diunggah, sistem mencocokkan token revisi dengan data pengajuan mahasiswa secara otomatis tanpa perlu mengunduh, mengedit tanda tangan manual, lalu mengunggah ulang PDF.
4. Periksa ringkasan perubahan mahasiswa dan pratinjau PDF revisi.
5. Masukkan catatan persetujuan atau alasan penolakan, lalu pilih **Setujui Revisi** atau **Tolak Revisi**.

### 3. Sidang Proposal & Rekap Hasil Sidang

Halaman ini menggabungkan pencatatan nilai sidang oleh dosen penguji/pembimbing dan rekapitulasi hasil sidang:

#### A. Input Hasil Sidang Proposal

1. Pada tab **Input Hasil Sidang**, pilih mahasiswa yang dijadwalkan mengikuti sidang proposal.
2. Sistem menampilkan identitas mahasiswa, IPK, judul awal, judul baru (jika ada penyesuaian), serta daftar hasil review dari dosen penguji lain (maksimal 4 penguji; kolom penguji ke-5 telah dihapus sesuai *Alteration*).
3. Dosen dapat mengunduh/mempratinjau PDF proposal dan riwayat pengajuan sebelumnya.
4. Pilih status keputusan sidang (**Diterima**, **Diperbaiki**, **Perbaikan Bersyarat**, atau **Ditolak**), isi catatan/syarat perbaikan, dan sesuaikan **Judul Baru** (tersedia tombol bantu *Title Case* dari judul asli).
5. Klik **Simpan** untuk menetapkan hasil sidang.

#### B. Rekap Hasil Sidang Proposal

1. Buka tab **Rekap Hasil Sidang**.
2. Filter data berdasarkan **Periode** dan **Jurusan/Program Studi**.
3. Daftar mahasiswa dikelompokkan berdasarkan 4 status keputusan: **Diterima**, **Diperbaiki**, **Perbaikan Bersyarat**, dan **Ditolak**.
4. Tersedia tombol untuk mengekspor/mencetak rekapitulasi hasil sidang.

### 4. Rekomendasi Judul Proposal

1. Dosen melihat daftar topik penelitian yang pernah diajukan beserta kuota dan statusnya (`Tersedia` atau `Reserved` saat diambil mahasiswa).
2. Klik **Tambah Topik Baru** untuk membuka modal pengisian: **Judul Topik**, **Bidang Minat**, **Kuota Mahasiswa**, **Deskripsi**, dan **Prasyarat Teknis**.
3. Simpan topik agar langsung muncul di daftar rekomendasi judul mahasiswa.
4. Dosen dapat mengubah status topik atau menghapus topik yang sudah tidak relevan.

### 5. Promotor S3 (*Doctor Degree*)

Khusus dosen dengan peran struktural `promotor-s3`, modul ini memfasilitasi pembimbingan program Doktoral (S3):

1. Pilih mahasiswa doktoral bimbingan dari daftar.
2. Pantau progres **5 Tahap Sidang Bertingkat**: *Ujian Kualifikasi*, *Proposal Disertasi*, *Ujian Kelayakan*, *Sidang Tertutup*, dan *Promosi Terbuka*.
3. **Logbook Bimbingan Riset**: Tinjau catatan bimbingan berkala mahasiswa, berikan status (`Disetujui` atau `Perlu Revisi`), atau tambahkan catatan bimbingan baru.
4. **Pelacak Luaran Publikasi Ilmiah**: Catat dan pantau status publikasi jurnal (seperti `Scopus Q1`–`Q4` atau `WoS`) sebagai syarat kelayakan maju sidang disertasi.
5. **Naik Tahap**: Ajukan/tetapkan kelayakan mahasiswa untuk berpindah ke tahap sidang doktoral berikutnya.

### 6. Kalender & Sinkronisasi Jadwal

1. Menampilkan daftar agenda pribadi dosen (jadwal mengajar dan jadwal bimbingan).
2. Klik **Tambah Jadwal** untuk menambahkan blok waktu berhalangan (tanggal, hari, jam mulai–selesai, kategori `Mengajar`/`Bimbingan`, dan ruangan).
3. Sistem memindai silang (*cross-check*) jadwal pribadi dosen terhadap slot ruang ujian yang dialokasikan oleh BAA untuk menampilkan status ketersediaan (`Bebas Bentrok` atau `Bentrok`).

### 7. Cari Dokumen TA & Tesis

Menggunakan komponen pencarian arsip terpadu yang telah disederhanakan sesuai *Alteration*:

- Pencarian berdasarkan NRP, nama, judul, atau isi abstrak.
- Filter tanpa checkbox lama (jika input kosong, tidak membatasi hasil) mencakup dosen pembimbing, co-pembimbing, jenis dokumen, periode, program studi, dan **Tag**.
- Tabel hasil menampilkan kolom **IPK** (sesuai *Alteration*), **Show Entries** (5, 10, atau 25 baris), navigasi nomor halaman, dialog **Detail**, serta pratinjau/unduh PDF.

---

## Bagian II — Alur Kerja Fitur Kaprodi

### 1. Dashboard Kaprodi

- Menampilkan identitas Kaprodi, program studi yang dikelola, serta periode semester aktif.
- **Ringkasan Antrean**: Jumlah proposal yang belum memiliki tim reviewer (`Menunggu reviewer`) dan proposal yang sudah memiliki reviewer tetapi belum dijadwalkan sidangnya (`Siap dijadwalkan`).
- **Tabel Proposal Menunggu Reviewer**: Daftar proposal masuk beserta tag bidang minat, status, dan tanggal pengajuan dengan tautan cepat ke halaman **Plotting Reviewer**.
- **Ringkasan Tahap & Kuota Dosen**: Distribusi jumlah pengajuan per tahap (*Verifikasi Kaprodi / Plotting*, *Sidang Proposal*, *Revisi Proposal*, *Pengesahan Akhir*) serta pemantauan rasio kuota bimbingan aktif tiap dosen.

### 2. Plotting Reviewer Proposal, Penguji TA, & Approval QR

Halaman ini menjadi pusat penugasan dewan penguji dan validasi akhir tingkat program studi:

#### A. Tab Plotting Reviewer Proposal (*Recommender System*)

1. Filter daftar proposal berdasarkan periode.
2. Pilih proposal mahasiswa untuk membuka panel penugasan reviewer.
3. Sistem secara otomatis menghitung dan merekomendasikan dosen reviewer berdasarkan kecocokan **Tag** proposal dengan bidang keahlian dosen (*recommender system*) serta mempertimbangkan beban aktif reviewer.
4. Kaprodi dapat menerima rekomendasi sistem atau menyesuaikan pilihan dosen reviewer secara manual.
5. Klik **Simpan Reviewer**. Sistem memperbarui daftar reviewer proposal dan mengirim notifikasi ke dosen yang ditunjuk.

#### B. Tab Plotting Penguji TA

1. Pilih mahasiswa yang akan mengikuti sidang akhir/seminar TA.
2. Sistem merekomendasikan tim penguji TA secara otomatis dengan aturan **minimal 2 dosen penguji berasal dari reviewer proposal sebelumnya**.
3. Kaprodi juga dapat menetapkan atau menyesuaikan dosen pembimbing utama dan co-pembimbing jika diperlukan (misalnya penetapan co-pembimbing setelah sidang proposal).
4. Simpan penugasan penguji TA.

#### C. Tab Approval Revisi (QR)

1. Menampilkan daftar pengajuan mahasiswa yang telah mengunggah revisi dan memiliki token QR.
2. Kaprodi dapat mengunggah gambar QR atau memilih pengajuan untuk memverifikasi keabsahan revisi di tingkat program studi, mengisi catatan, dan menyetujui/menolak revisi.

### 3. Penjadwalan Sidang Otomatis Berbasis Ketersediaan

1. Pada tab **Belum Dijadwalkan**, pilih proposal yang sudah memiliki reviewer dan siap disidangkan.
2. Klik **Jadwalkan Sidang** untuk membuka modal penjadwalan.
3. Sistem melakukan pemindaian silang (*cross-check*) antara slot ruang ujian yang dialokasikan oleh BAA dengan jadwal mengajar dan jadwal bimbingan seluruh dosen.
4. Pilih slot waktu yang ditandai **Bebas Bentrok** (*conflict-free*), lalu tentukan **Dosen Penguji 1** dan **Dosen Penguji 2** (harus berbeda; secara bawaan diambil dari tim reviewer proposal).
5. Klik **Konfirmasi Jadwal**. Sistem menyimpan jadwal (tanggal, jam, ruangan, penguji), memindahkan data ke tab **Sudah Dijadwalkan**, serta mengirim notifikasi ke mahasiswa dan dosen penguji.

### 4. Setting Maksimum Proposal

1. Pilih **Jurusan/Program Studi** yang akan diatur batas kuotanya.
2. Tentukan nilai **Maksimum Proposal per Dosen per Periode** (misalnya `4`) dan **Maksimum Proposal per Dosen per Semester** (misalnya `6` atau `12`).
3. Klik **Simpan Pengaturan**.
4. Sistem langsung menerapkan batas baru tersebut pada validasi pemilihan pembimbing di halaman **Upload Proposal** dan **Upload Revisi** mahasiswa, serta menampilkan tabel pemantauan beban bimbingan tiap dosen saat ini.

### 5. Laporan Kaprodi

Menyediakan tiga tab pemantauan dengan filter **Periode** dan tombol ekspor CSV:

1. **Laporan Bimbingan**: Menampilkan akumulasi jumlah mahasiswa bimbingan per dosen (sebagai Pembimbing Utama, Co-Pembimbing, dan Total) untuk memantau pemerataan beban bimbingan.
2. **Laporan Review**: Menampilkan daftar seluruh evaluasi/review yang telah diberikan oleh dosen penilai beserta status keputusan dan catatan singkatnya.
3. **Laporan Upload**: Menampilkan statistik per periode berupa jumlah proposal diunggah, jumlah **Diterima**, **Diperbaiki**, **Perbaikan Bersyarat**, **Ditolak**, dan jumlah SK yang telah diterbitkan (penerbitan SK dilakukan oleh Admin / BAA, sedangkan Kaprodi hanya memantau statusnya).

---

## Fitur Lama yang Dihapus atau Dialihkan (*Alteration*)

Sesuai hasil analisis *Alteration* pada spesifikasi PDF (halaman 24–25), fitur-fitur berikut tidak lagi digunakan pada alur Kaprodi dan Dosen:

| Fitur Lama | Status | Alasan & Pengalihan |
| --- | --- | --- |
| **Plotting Pra-Reviewer Proposal** | Dihapus | Fungsi kelayakan awal sebelum sidang dialihkan langsung kepada dosen pembimbing. |
| **Info Review Per Mahasiswa** | Dialihkan | Jarang digunakan terpisah; peninjauan isi review digabung ke halaman **Sidang Proposal / Hasil Sidang**. |
| **Revisi Kaprodi** | Dihapus | Keputusan sidang bersifat final sehingga revisi terpisah oleh Kaprodi tidak diperlukan lagi. |
| **Master Periode (Kaprodi & Dekan)** | Dialihkan | Pengaturan tanggal dan periode sidang kini dikelola terpusat oleh **BAA / Admin**. |
| **Ubah Sekretaris Rapat** | Dihapus | Pencatatan hasil sidang dilakukan langsung oleh dosen pembimbing dan dewan penguji di ruangan. |
| **Penilaian Penguji ke-5** | Dihapus | Dewan penguji proposal saat ini dibatasi maksimal 4 dosen penguji. |
| **Informasi TA pada Ubah Profil** | Dihapus | Data TA bersifat otomatis dan sudah ditampilkan lebih lengkap pada halaman hasil sidang. |

---

## Ketentuan Tampilan (`design(1).md`)

Seluruh antarmuka Kaprodi dan Dosen mengikuti standar visual Portal Akademik Tugas Akhir ISTTS:

- **Palet Warna**: Latar utama `#F8FAFC`, kartu `#FFFFFF` dengan garis batas `#E2E8F0`, warna utama *Deep Navy* `#0F2A66` (hover `#1A3B8B`), dan aksen sekunder `#0284C7`.
- **Tipografi**: **Manrope** untuk judul halaman/bagian (`headline-lg`, `headline-md`, `headline-sm`) dan **Public Sans** untuk teks isi, tabel, label, dan badge (`body-base`, `label-md`).
- **Status Badge**: Pill `rounded-full` dengan warna semantik konsisten (`Diterima` hijau `#15803D`/`#DCFCE7`, `Perlu Revisi`/`Diperbaiki` oranye `#C2410C`/`#FFEDD5`, `Ditolak` merah `#B91C1C`/`#FEE2E2`, `Menunggu Verifikasi` biru `#1D4ED8`/`#EFF6FF`).
- **Hirarki Aksi (*One Primary Action Per View*)**: Setiap halaman/panel hanya menampilkan maksimal satu tombol aksi utama solid `#0F2A66`; aksi sekunder menggunakan tombol garis tepi (`#FFFFFF` / `#CBD5E1`).
- **Anti-Slop**: Menggunakan bahasa Indonesia akademik yang formal dan ringkas tanpa emoji, tanda seru, gradien dekoratif, kartu bersarang berlebihan, atau metrik/grafik hiasan tanpa fungsi akademik.

---

## Penyimpanan, Batas Simulasi, dan Pengujian

- **Penyimpanan Lokal**: Seluruh data akun, sesi, pengajuan, plotting reviewer, jadwal sidang, kuota maksimum, logbook S3, dan notifikasi disimpan pada `localStorage` dengan kunci `istts_portal_ta_state_v3`. Berkas PDF unggahan dan lampiran koreksi disimpan pada IndexedDB melalui `fileStorage.ts`.
- **Batas Simulasi**: Pengiriman email notifikasi resmi, sinkronisasi jadwal mengajar langsung dari sistem akademik BAA, dan tanda tangan digital tersertifikasi disimulasikan secara lokal di peramban.
- **Pengujian Terkait**: Alur login terintegrasi dan plotting Kaprodi turut diuji pada [integrasi-login.spec.mjs](tests/mahasiswa/integrasi-login.spec.mjs) dan [kaprodi-plotting.spec.mjs](tests/mahasiswa/kaprodi-plotting.spec.mjs).
