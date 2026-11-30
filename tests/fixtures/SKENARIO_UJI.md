# Skenario uji DRILLGUARD + RBES

Empat dataset **uji sintetis** untuk mencoba seluruh fitur aplikasi dan RBES (Asisten DRILLGUARD berbasis aturan). Bukan data lapangan.
Parameter drilling normal memakai rata-rata Riazi et al. (2022) ±5%; susunan kejadian tiap skenario adalah rancangan uji (asumsi).
Isi dokumen ini dihasilkan otomatis dari aplikasi (`npx vite-node tests/fixtures/build-skenario-doc.ts`), jadi angka dan jawaban sama dengan yang tampil di layar.

## Cara memakai

1. Login, buka **Data & Model → Log operasi → Pilih file**, impor salah satu file `.csv` atau `.xlsx`, pilih **Ganti seluruh log**.
2. Untuk menguji HSSE, isi data di halaman **HSSE Monitoring** sesuai langkah tiap skenario (data HSSE tidak ada di file log).
3. Buka tombol **Asisten** di kanan bawah dan ajukan pertanyaan uji. Bandingkan dengan jawaban yang diharapkan di bawah.
4. Untuk mengembalikan data contoh utama, impor lagi `data_literatur_8half.csv`.

| Skenario | File | Yang diuji |
|---|---|---|
| Skenario 1 | `skenario1_stuck_pipe.csv` / `.xlsx` | Klasifikasi S2 dari torsi, pola dominan stuck pipe "didahului S2", rekomendasi WOB/RPM/torsi, recall cukup baik. |
| Skenario 2 | `skenario2_operasi_lancar.csv` / `.xlsx` | Kasus tepi: S3 tidak pernah muncul → baris S3 & S4 "data belum cukup", MFPT ∞, IR 0, tidak ada peringatan, precision/recall tidak bisa dihitung. |
| Skenario 3 | `skenario3_peralatan_mendadak.csv` / `.xlsx` | Batas model: p₂₃ = 0 sehingga peringatan dini tidak bisa menangkap NPT (recall 0%); pola dominan diambil dari keseluruhan NPT. |
| Skenario 4 | `skenario4_kritis_sedang_npt.csv` / `.xlsx` | Status manual mengalahkan aturan, kolom kosong diabaikan, parser tanggal Indonesia, kondisi "sedang NPT" (IR 100, waktu ke NPT 0), banyak peringatan. |

## Skenario 1 — Stuck pipe dominan (gejala torsi naik)

**Cerita data:** Lima kali stuck pipe, masing-masing didahului 1–2 jam torsi naik 28–40% dan ROP turun; satu lost circulation; dua kali ROP turun tanpa berlanjut NPT.

**Yang diuji:** Klasifikasi S2 dari torsi, pola dominan stuck pipe "didahului S2", rekomendasi WOB/RPM/torsi, recall cukup baik.

**Hasil yang diharapkan di aplikasi:**

- 77 baris log → 436 interval (4 hari 13 jam).
- Porsi waktu: S1 63%, S2 9%, S3 21%, S4 7%.
- Kondisi terakhir: S1, IR 8, waktu ke NPT 13 jam 3 menit.
- p₂₃ = 0,154; baris "data belum cukup": tidak ada.
- Pola dominan: Stuck pipe (didahului S2); 19 peringatan terbit.
- Validasi (H 2 jam): accuracy 97%, precision 100%, recall 75%.

**Siapkan HSSE (untuk pertanyaan HSSE):**

- H₂S = 5 ppm
- Centang PTW aktif
- Peta zona: Budi (roughneck) ±5 m timur laut, Sari ±30 m selatan

**Pertanyaan uji RBES dan jawaban yang diharapkan:**

| Pertanyaan | Topik terdeteksi | Inti jawaban |
|---|---|---|
| Bagaimana kondisi sekarang? | `status` | Kondisi terakhir (06/02/2026 18:45) di skenario1_stuck_pipe: • Status operasi: S1 Normal Drilling. • Indeks Risiko NPT: 8 (Low), artinya peluang NPT dalam 2 jam ke depan sekitar 8%. |
| Kenapa risikonya segitu? | `why` | IR saat ini 8 (Low) dihitung dari status S1 Normal Drilling dan pola perpindahan di data. • Dari S1, peluang per interval: bertahan 0,97, ke S2 0,03. • Dari S2 (abnormal), peluang langsung ke NPT 0,15 per interval; inilah jalur utama menuju NPT. |
| Apa yang harus dilakukan? | `advice` | Risiko Low. Operasi berjalan normal; selesaikan tinjauan 19 peringatan yang masih aktif. Pola dominan di data: stuck pipe (paling sering didahului S2). Rekomendasi: • Evaluasi kondisi lubang sumur. |
| Kapan NPT berikutnya? | `ttn` | Dari status S1 Normal Drilling, perkiraan rata-rata waktu menuju NPT: ± 13 jam 3 menit. • Dari S1: 13 jam 3 menit • Dari S2: 4 jam 29 menit • Dari S4: 14 jam 20 menit. Ini nilai rata-rata (MFPT), bukan jadwal pasti; NPT bisa terjadi lebih cepat atau lebih l… |
| Berapa total kerugian NPT? | `npt` | Total NPT tercatat 22 jam 45 menit dari 4 hari 13 jam operasi (20,9%). • Stuck pipe: 19 jam 45 menit dalam 5 episode. • Lost circulation: 3 jam dalam 1 episode. |
| Ringkasan hari terakhir | `daily` | Ringkasan 06/02/2026 (19 jam tercatat): • Porsi waktu: normal 11 jam 45 menit, abnormal 1 jam 30 menit, NPT 4 jam 30 menit, pemulihan 1 jam 15 menit. • NPT per jenis: stuck pipe 4 jam 30 menit. |
| Kalau p23 turun 15%, hemat berapa? | `scenario` | Skenario: peluang S2 → S3 turun 15%, durasi NPT dipersingkat 0% (asumsi), dihitung untuk 4 hari 13 jam. • p₂₃: 0,15 → 0,13; IR dari S2: 63,8 → 54,5. • NPT harapan: 22 jam 5 menit → 19 jam 34 menit. |
| Berapa peluang S2 ke S3? | `transition` | Peluang S2 → S3 per interval 15 menit = 0,15 (6 dari 39 perpindahan yang keluar dari S2). |
| Berapa recall modelnya? | `validation` | Hasil uji pada 20% data terakhir (62 titik, horizon 2 jam): • Accuracy 96,8%, Precision 100%, Recall 75%, F1 0,86. • Brier score 0,047; MAE waktu ke NPT 6 jam 14 menit. |
| Bagaimana kondisi HSSE? | `hsse` | Tingkat risiko HSSE: Pantau (dinilai terpisah dari Indeks Risiko NPT). • H₂S: aman, 5 ppm < 10 ppm (di bawah alarm umum, OSHA). • Red zone: pantau, 1 personel di red zone dengan PTW aktif. |
| Berapa orang di zona merah? | `zones` | 2 personel di sekitar pusat: 1 di zona merah (≤ 10 m), 0 di zona kuning (≤ 25 m), 1 di zona hijau. • Zona merah: Budi (roughneck), 5 m ke arah timur laut. PTW aktif: tetap batasi dan awasi personel di zona merah. |
| Apa itu MFPT? | `define` | MFPT (Mean First Passage Time): Perkiraan rata-rata waktu sampai operasi pertama kali masuk ke status NPT, dihitung dari pola perpindahan status. |

## Skenario 2 — Operasi lancar tanpa NPT

**Cerita data:** Tiga hari drilling normal dengan tiga kali ROP turun sesaat; tidak ada NPT sama sekali.

**Yang diuji:** Kasus tepi: S3 tidak pernah muncul → baris S3 & S4 "data belum cukup", MFPT ∞, IR 0, tidak ada peringatan, precision/recall tidak bisa dihitung.

**Hasil yang diharapkan di aplikasi:**

- 54 baris log → 251 interval (2 hari 14 jam).
- Porsi waktu: S1 94%, S2 6%, S3 0%, S4 0%.
- Kondisi terakhir: S1, IR 0, waktu ke NPT ∞.
- p₂₃ = 0; baris "data belum cukup": S3, S4.
- Pola dominan: tidak ada NPT; 0 peringatan terbit.
- Validasi (H 2 jam): accuracy 100%, precision —, recall —.

**Siapkan HSSE (untuk pertanyaan HSSE):**

- H₂S = 0 ppm
- Peta zona: dua personel di zona hijau (±30–36 m)

**Pertanyaan uji RBES dan jawaban yang diharapkan:**

| Pertanyaan | Topik terdeteksi | Inti jawaban |
|---|---|---|
| Bagaimana kondisi sekarang? | `status` | Kondisi terakhir (11/03/2026 14:30) di skenario2_operasi_lancar: • Status operasi: S1 Normal Drilling. • Indeks Risiko NPT: 0 (Low), artinya peluang NPT dalam 2 jam ke depan sekitar 0%. |
| Kenapa risikonya segitu? | `why` | IR saat ini 0 (Low) dihitung dari status S1 Normal Drilling dan pola perpindahan di data. • Dari S1, peluang per interval: bertahan 0,99, ke S2 0,01. • Dari S2 (abnormal), peluang langsung ke NPT 0,00 per interval; inilah jalur utama menuju NPT. |
| Apa yang harus dilakukan? | `advice` | Risiko Low. Operasi berjalan normal; lanjutkan pemantauan rutin. Catatan: pendukung keputusan, bukan pengganti penilaian engineer dan SOP operator. |
| Kapan NPT berikutnya? | `ttn` | Dari status S1 Normal Drilling, perkiraan rata-rata waktu menuju NPT: ∞ (NPT tidak tercapai). • Dari S1: ∞ (tidak tercapai) • Dari S2: ∞ (tidak tercapai) • Dari S4: ∞ (tidak tercapai). Ini nilai rata-rata (MFPT), bukan jadwal pasti; NPT bisa terjadi lebih c… |
| Berapa total kerugian NPT? | `npt` | Total NPT tercatat 0 menit dari 2 hari 14 jam operasi (0%). Estimasi kerugian US$0, diesel 0 L, emisi 0 kg CO₂ (tarif US$94.000/hari, 100% dibayar saat NPT). |
| Ringkasan hari terakhir | `daily` | Ringkasan 11/03/2026 (14 jam 45 menit tercatat): • Porsi waktu: normal 13 jam 45 menit, abnormal 1 jam, NPT 0 menit, pemulihan 0 menit. • Tidak ada NPT pada hari ini. |
| Kalau p23 turun 15%, hemat berapa? | `scenario` | Skenario: peluang S2 → S3 turun 15%, durasi NPT dipersingkat 0% (asumsi), dihitung untuk 2 hari 14 jam. • p₂₃: 0,00 → 0,00; IR dari S2: 0 → 0. • NPT harapan: 0 menit → 0 menit. |
| Berapa peluang S2 ke S3? | `transition` | Peluang S2 → S3 per interval 15 menit = 0,00 (0 dari 14 perpindahan yang keluar dari S2). |
| Berapa recall modelnya? | `validation` | Hasil uji pada 20% data terakhir (43 titik, horizon 2 jam): • Accuracy 100%, Precision —, Recall —, F1 —. • Brier score 0; MAE waktu ke NPT —. |
| Bagaimana kondisi HSSE? | `hsse` | Tingkat risiko HSSE: Aman (dinilai terpisah dari Indeks Risiko NPT). • H₂S: aman, 0 ppm < 10 ppm (di bawah alarm umum, OSHA). • Red zone: aman, Tidak ada personel di red zone. |
| Berapa orang di zona merah? | `zones` | 2 personel di sekitar pusat: 0 di zona merah (≤ 10 m), 0 di zona kuning (≤ 25 m), 2 di zona hijau. Tidak ada personel di zona merah. |
| Apa itu MFPT? | `define` | MFPT (Mean First Passage Time): Perkiraan rata-rata waktu sampai operasi pertama kali masuk ke status NPT, dihitung dari pola perpindahan status. |

## Skenario 3 — Kegagalan peralatan mendadak (tanpa gejala)

**Cerita data:** Enam kegagalan peralatan langsung dari kondisi normal tanpa gejala S2; empat kali ROP turun yang tidak berlanjut NPT.

**Yang diuji:** Batas model: p₂₃ = 0 sehingga peringatan dini tidak bisa menangkap NPT (recall 0%); pola dominan diambil dari keseluruhan NPT.

**Hasil yang diharapkan di aplikasi:**

- 87 baris log → 408 interval (4 hari 6 jam).
- Porsi waktu: S1 78%, S2 4%, S3 13%, S4 4%.
- Kondisi terakhir: S1, IR 13,7, waktu ke NPT 13 jam 57 menit.
- p₂₃ = 0; baris "data belum cukup": tidak ada.
- Pola dominan: Kegagalan peralatan (dari keseluruhan NPT); 16 peringatan terbit.
- Validasi (H 2 jam): accuracy 88%, precision —, recall 0%.

**Siapkan HSSE (untuk pertanyaan HSSE):**

- Kecepatan angin = 40, batas angin crane = 35
- Catat 1 near miss keparahan sedang (status terbuka)

**Pertanyaan uji RBES dan jawaban yang diharapkan:**

| Pertanyaan | Topik terdeteksi | Inti jawaban |
|---|---|---|
| Bagaimana kondisi sekarang? | `status` | Kondisi terakhir (17/04/2026 11:45) di skenario3_peralatan_mendadak: • Status operasi: S1 Normal Drilling. • Indeks Risiko NPT: 13,7 (Low), artinya peluang NPT dalam 2 jam ke depan sekitar 14%. |
| Kenapa risikonya segitu? | `why` | IR saat ini 13,7 (Low) dihitung dari status S1 Normal Drilling dan pola perpindahan di data. • Dari S1, peluang per interval: bertahan 0,97, ke S3 0,02, ke S2 0,01. • Dari S2 (abnormal), peluang langsung ke NPT 0,00 per interval; inilah jalur utama menuju NPT. |
| Apa yang harus dilakukan? | `advice` | Risiko Low. Operasi berjalan normal; selesaikan tinjauan 16 peringatan yang masih aktif. Pola dominan di data: kegagalan peralatan. Rekomendasi: • Lakukan pemeriksaan peralatan oleh tim drilling. |
| Kapan NPT berikutnya? | `ttn` | Dari status S1 Normal Drilling, perkiraan rata-rata waktu menuju NPT: ± 13 jam 57 menit. • Dari S1: 13 jam 57 menit • Dari S2: 14 jam 57 menit • Dari S4: 14 jam 40 menit. Ini nilai rata-rata (MFPT), bukan jadwal pasti; NPT bisa terjadi lebih cepat atau lebi… |
| Berapa total kerugian NPT? | `npt` | Total NPT tercatat 13 jam 45 menit dari 4 hari 6 jam operasi (13,5%). • Kegagalan peralatan: 13 jam 45 menit dalam 6 episode. Estimasi kerugian US$53.854, diesel 11,5 m³, emisi 28 t CO₂ (tarif US$94.000/hari, 100% dibayar saat NPT). |
| Ringkasan hari terakhir | `daily` | Ringkasan 17/04/2026 (12 jam tercatat): • Porsi waktu: normal 9 jam 15 menit, abnormal 0 menit, NPT 2 jam 15 menit, pemulihan 30 menit. • NPT per jenis: kegagalan peralatan 2 jam 15 menit. |
| Kalau p23 turun 15%, hemat berapa? | `scenario` | Skenario: peluang S2 → S3 turun 15%, durasi NPT dipersingkat 0% (asumsi), dihitung untuk 4 hari 6 jam. • p₂₃: 0,00 → 0,00; IR dari S2: 7,8 → 7,8. • NPT harapan: 13 jam 32 menit → 13 jam 32 menit. |
| Berapa peluang S2 ke S3? | `transition` | Peluang S2 → S3 per interval 15 menit = 0,00 (0 dari 16 perpindahan yang keluar dari S2). |
| Berapa recall modelnya? | `validation` | Hasil uji pada 20% data terakhir (65 titik, horizon 2 jam): • Accuracy 87,7%, Precision —, Recall 0%, F1 —. • Brier score 0,107; MAE waktu ke NPT 6 jam 47 menit. |
| Bagaimana kondisi HSSE? | `hsse` | Tingkat risiko HSSE: Bahaya (dinilai terpisah dari Indeks Risiko NPT). • Angin & crane: bahaya, Angin 40 ≥ batas crane 35: hentikan operasi angkat. • Insiden & near miss: pantau, 1 kejadian masih terbuka dan perlu tindak lanjut. |
| Berapa orang di zona merah? | `zones` | Belum ada personel di peta zona. Tambahkan posisi personel di HSSE Monitoring → Peta zona personel. |
| Apa itu MFPT? | `define` | MFPT (Mean First Passage Time): Perkiraan rata-rata waktu sampai operasi pertama kali masuk ke status NPT, dihitung dari pola perpindahan status. |

## Skenario 4 — Kritis: lost circulation berulang, data tidak rapi, sedang NPT

**Cerita data:** Delapan lost circulation panjang (3–8 jam) dengan gejala tekanan pompa & laju alir turun; ada status manual S2 dan S3, kolom WOB/RPM kosong di beberapa baris, tanggal format DD/MM/YYYY; data berakhir saat NPT masih berlangsung.

**Yang diuji:** Status manual mengalahkan aturan, kolom kosong diabaikan, parser tanggal Indonesia, kondisi "sedang NPT" (IR 100, waktu ke NPT 0), banyak peringatan.

**Hasil yang diharapkan di aplikasi:**

- 58 baris log → 443 interval (4 hari 14 jam).
- Porsi waktu: S1 34%, S2 10%, S3 35%, S4 22%.
- Kondisi terakhir: S3, IR 100, waktu ke NPT sedang NPT.
- p₂₃ = 0,186; baris "data belum cukup": tidak ada.
- Pola dominan: Lost circulation (didahului S2); 20 peringatan terbit.
- Validasi (H 2 jam): accuracy 89%, precision 100%, recall 56%.

**Siapkan HSSE (untuk pertanyaan HSSE):**

- H₂S = 25 ppm
- PTW tidak aktif
- Peta zona: X & Y di zona merah (±3–6 m), Z di zona kuning (±15 m)
- Catat 1 near miss keparahan tinggi (terbuka)

**Pertanyaan uji RBES dan jawaban yang diharapkan:**

| Pertanyaan | Topik terdeteksi | Inti jawaban |
|---|---|---|
| Bagaimana kondisi sekarang? | `status` | Kondisi terakhir (22/05/2026 14:30) di skenario4_kritis_sedang_npt: • Status operasi: S3 Non-Productive Time. • Indeks Risiko NPT: 100 (Critical), artinya peluang NPT dalam 2 jam ke depan sekitar 100%. |
| Kenapa risikonya segitu? | `why` | IR saat ini 100 (Critical) dihitung dari status S3 Non-Productive Time dan pola perpindahan di data. • Dari S3, peluang per interval: bertahan 0,95, ke S4 0,05, ke S1 0,01. • Dari S2 (abnormal), peluang langsung ke NPT 0,19 per interval; inilah jalur utama … |
| Apa yang harus dilakukan? | `advice` | Operasi sedang NPT. Jalankan prosedur penanganan sesuai SOP operator dan catat aktivitas pemulihan di log. Pola dominan di data: lost circulation (paling sering didahului S2). Rekomendasi: • Evaluasi indikasi kehilangan fluida pengeboran. |
| Kapan NPT berikutnya? | `ttn` | Operasi sedang NPT sekarang. Setelah kembali beroperasi, perkiraan rata-rata waktu menuju NPT berikutnya: • Dari S1: 6 jam 39 menit • Dari S2: 1 jam 56 menit • Dari S4: 8 jam 27 menit. Ini nilai rata-rata (MFPT), bukan jadwal pasti; NPT bisa terjadi lebih c… |
| Berapa total kerugian NPT? | `npt` | Total NPT tercatat 1 hari 14 jam dari 4 hari 14 jam operasi (34,5%). • Lost circulation: 1 hari 11 jam dalam 8 episode. • NPT lainnya: 3 jam dalam 1 episode. |
| Ringkasan hari terakhir | `daily` | Ringkasan 22/05/2026 (14 jam 45 menit tercatat): • Porsi waktu: normal 3 jam, abnormal 2 jam 15 menit, NPT 6 jam, pemulihan 3 jam 30 menit. • NPT per jenis: lost circulation 6 jam. |
| Kalau p23 turun 15%, hemat berapa? | `scenario` | Skenario: peluang S2 → S3 turun 15%, durasi NPT dipersingkat 0% (asumsi), dihitung untuk 4 hari 14 jam. • p₂₃: 0,19 → 0,16; IR dari S2: 76 → 65,3. • NPT harapan: 1 hari 15 jam → 1 hari 12 jam. |
| Berapa peluang S2 ke S3? | `transition` | Peluang S2 → S3 per interval 15 menit = 0,19 (8 dari 43 perpindahan yang keluar dari S2). |
| Berapa recall modelnya? | `validation` | Hasil uji pada 20% data terakhir (65 titik, horizon 2 jam): • Accuracy 89,2%, Precision 100%, Recall 56,3%, F1 0,72. • Brier score 0,104; MAE waktu ke NPT 2 jam 40 menit. |
| Bagaimana kondisi HSSE? | `hsse` | Tingkat risiko HSSE: Bahaya (dinilai terpisah dari Indeks Risiko NPT). • H₂S: bahaya, 25 ppm ≥ 20 ppm (setpoint detektor tetap, BSEE). • Red zone: bahaya, 2 personel di red zone tanpa PTW aktif. |
| Berapa orang di zona merah? | `zones` | 3 personel di sekitar pusat: 2 di zona merah (≤ 10 m), 1 di zona kuning (≤ 25 m), 0 di zona hijau. • Zona merah: X, 2,8 m ke arah timur laut. • Zona merah: Y, 5,8 m ke arah barat laut. |
| Apa itu MFPT? | `define` | MFPT (Mean First Passage Time): Perkiraan rata-rata waktu sampai operasi pertama kali masuk ke status NPT, dihitung dari pola perpindahan status. |

## Catatan

- Tes otomatis untuk keempat skenario ada di `tests/scenarios.test.ts` (dijalankan dengan `npm run test`).
- File dibuat ulang dengan `node tests/fixtures/generate-skenario.mjs` (deterministik).
- Pertanyaan "hari ini" akan dijawab bahwa tidak ada log untuk tanggal hari ini, lalu RBES menampilkan hari terakhir yang ada datanya.