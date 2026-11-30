# Data simulasi seksi 8-1/2" terkalibrasi literatur

File: `data_literatur_8half.csv` / `data_literatur_8half.xlsx` (106 baris DDR, 7 hari, 682 interval 15 menit).
Dibuat oleh `generate-literatur.mjs` (deterministik). **Ini data simulasi, bukan data lapangan.**
Full paper DRILLGUARD belum memuat data operasi (bab Hasil dan Pembahasan masih kosong), sehingga statistik
pembentuknya diambil dari paper 2022–2025 berikut. Hal yang tidak tersedia di paper tersebut ditandai **asumsi**.

## Angka dari literatur

| Besaran | Nilai yang dipakai | Sumber |
|---|---|---|
| Porsi NPT seksi 8-1/2" | 825 jam NPT / 2.661,5 jam operasi = 31,0% | Ariyon et al. (2024), Tabel 3 |
| Komposisi NPT 8-1/2" | Lost circulation 633,75 jam (76,8%); peralatan 99,75 jam (CIRSYS, pipe handling, top drive, drawworks, DP, BHA, crane, komputer, EQP); lainnya 91,5 jam (OTS, fluid conditioning, DS/WS, cuaca) | Ariyon et al. (2024), Tabel 6 |
| Frekuensi kejadian NPT | 803 kejadian dari 701 DDR ≈ 1,15 kejadian/hari | Karnot et al. (2025) |
| WOB | rata-rata 23,29 k-lbs (rentang 0,40–37,89) | Riazi et al. (2022), Tabel 2 |
| RPM | rata-rata 57,77 rpm (rentang 1,69–207,23) | Riazi et al. (2022), Tabel 2 |
| Tekanan pompa | rata-rata 1.274,14 psi (rentang 220,48–2.200,43) | Riazi et al. (2022), Tabel 2 |
| Laju alir (flow in) | rata-rata 720,48 gal/min (rentang 280,87–3.317,51) | Riazi et al. (2022), Tabel 2 |
| ROP | rata-rata 37,36 ft/jam = 11,39 m/jam (rentang 1,11–190,78 ft/jam) | Riazi et al. (2022), Tabel 2 |
| Kedalaman | dibatasi 105,7–2.296,4 m (346,63–7.533,96 ft) | Riazi et al. (2022), Tabel 2 |

Hasil generator: NPT 52 dari 170,5 jam (30,5%); lost circulation 40 jam (76,9% NPT), peralatan 6,25 jam (12,0%),
lainnya 5,75 jam (11,1%); 8 episode NPT dalam 7 hari; kedalaman 1.000 → 2.204,9 m.

## Asumsi (tidak berasal dari paper di atas)

- Panjang rekaman 7 hari, mulai 05/01/2026 06:00, kedalaman awal 1.000 m.
- Saat drilling normal, parameter bervariasi ±5% di sekitar rata-rata Riazi (statistik Riazi mencakup satu lapangan penuh,
  bukan satu seksi).
- Satu baris DDR drilling = 0,5–2 jam.
- Setiap lost circulation didahului gejala S2 selama 0,5–2 jam: tekanan pompa dan laju alir turun 20–30%.
  Karnot et al. (2025) hanya menyebut deteksi dapat dilakukan hingga 12 jam sebelumnya; besar penurunan adalah asumsi.
- Kegagalan peralatan dan NPT lainnya tidak didahului gejala parameter.
- Tiga episode S2 (ROP turun 35–45%) tidak berlanjut ke NPT.
- Pemulihan (S4) 1–2 jam setelah setiap episode NPT.
- Selama NPT dan pemulihan: ROP, WOB, RPM = 0; tekanan pompa dan laju alir tidak dicatat (kosong).
- Kolom torsi dikosongkan karena Riazi et al. (2022) melaporkan torsi permukaan dalam psi, bukan kft·lbf.
- Stuck pipe tidak muncul karena tidak tercatat pada rincian NPT 8-1/2" Ariyon et al. (2024).

## Catatan konteks

Lapangan pada Ariyon et al. (2024) adalah lapangan darat di Indonesia dengan biaya operasi harian 18.438 US$/hari,
sedangkan parameter biaya default aplikasi memakai rig jack-up (US$94.000/hari). Sesuaikan di Data & Model bila perlu.

## Referensi

- Ariyon, M., Rahman, B., Sastraningsih, E., & Mayes, A. (2024). The Mitigation of Risk Management: Non-Productive Time
  Analysis on Drilling Operations in ZY Field. *Journal of Geoscience, Engineering, Environment, and Technology*, 9(2).
  https://doi.org/10.25299/jgeet.2024.9.2.15261
- Karnot, M. H., et al. (2025). Deep Natural Language Processing for Automatic Root Cause Analysis of Non Productive Time
  Events in Drilling Reports. *SPE Annual Technical Conference and Exhibition*.
- Riazi, M., et al. (2022). Modelling rate of penetration in drilling operations using RBF, MLP, LSSVM, and DT models.
  *Scientific Reports*, 12, 11650. https://doi.org/10.1038/s41598-022-14710-z
