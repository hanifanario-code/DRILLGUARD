# DRILLGUARD — Drilling Risk and Downtime Guard

Aplikasi web sistem peringatan dini *Non-Productive Time* (NPT) pada operasi pengeboran, berbasis rantai Markov dan Markov Reward Model. Prototipe untuk Paper Competition IDEAS 2026.

- **Coba aplikasinya:** https://drillguard.netlify.app (tekan **Isi akun demo** di halaman login)
- **Dataset uji (CSV/XLSX):** https://drive.google.com/drive/folders/1DIgRLwjp1OA77EYe_h7kP32dfHxl2tyd

> Pendukung keputusan, bukan pengganti penilaian engineer dan SOP operator. Semua dataset di repo ini adalah **data simulasi**, bukan data lapangan.

## Fitur

| Halaman | Fungsi |
|---|---|
| Data & Model | Impor log operasi CSV/XLSX (beberapa file sekaligus), identitas sumur, parameter model, klasifikasi S1–S4 per baris beserta alasannya |
| Dashboard | Status terkini, Indeks Risiko NPT, waktu menuju NPT, ringkasan harian, tren risiko, timeline status, Pareto jenis NPT |
| Live Monitoring | Pemutaran ulang data historis seolah *real-time*, parameter pengeboran tersinkron |
| NPT Prediction | Matriks transisi P dan n<sub>ij</sub>, diagram rantai Markov, P(NPT ≤ H), MFPT, tab proses perhitungan langkah demi langkah |
| Early Warning | Peringatan saat kategori risiko naik atau status berpindah dengan kenaikan IR |
| Actual vs Predicted | Validasi kronologis 80/20: accuracy, precision, recall, F1, Brier score, MAE, kalibrasi |
| Mitigation | Rekomendasi per pola gangguan dan pencatatan tindak lanjut |
| Scenario & Impact | Markov Reward Model: biaya, diesel, dan emisi CO₂ dengan/tanpa skenario mitigasi |
| HSSE Monitoring | Peta zona personel (merah/kuning/hijau), H₂S, %LEL, angin, PTW, catatan insiden |
| Asisten | Tanya-jawab berbasis aturan (tanpa AI generatif) dari hasil perhitungan aplikasi |

## Metode singkat

- Status operasi: S1 *Normal Drilling*, S2 *Abnormal Operation*, S3 *Non-Productive Time*, S4 *Recovery*.
- Peluang transisi: p<sub>ij</sub> = n<sub>ij</sub> / Σ<sub>j</sub> n<sub>ij</sub>; prediksi π(k) = π(0)·P<sup>k</sup>.
- Indeks Risiko: IR = 100 × P(NPT ≤ H), dengan S3 sebagai status penyerap.
- Waktu menuju NPT (MFPT): t = (I − Q)<sup>−1</sup>·1, dikalikan durasi interval.
- Dampak: biaya = tarif rig × Δt/24, diesel per hari, CO₂ = diesel × 2,44 kg/L.

Kode mesin perhitungan ada di [`src/engine/`](src/engine) dan diuji dengan perhitungan tangan di [`tests/`](tests).

## Menjalankan secara lokal

Butuh Node.js 18 atau lebih baru.

```bash
npm install
npm run dev      # buka http://localhost:5173
npm test         # menjalankan unit test (Vitest)
npm run build    # build produksi ke folder dist/
```

Tidak ada backend, tidak ada API berbayar. Akun dan data tersimpan di `localStorage` peramban masing-masing pengguna.

## Teknologi

React 18 + TypeScript, Vite, Tailwind CSS, React Router, Recharts, Zustand, PapaParse, SheetJS, lucide-react, Vitest.

## Dataset uji

File ada di [`tests/fixtures/`](tests/fixtures) dan di folder Google Drive di atas:

- `data_literatur_8half` — data utama paper; porsi NPT dikalibrasi terhadap literatur (lihat `data_literatur_SUMBER.md`).
- `skenario1`–`skenario4` — kasus uji: stuck pipe, operasi lancar, kegagalan peralatan mendadak, kondisi kritis (lihat `SKENARIO_UJI.md`).

## Lisensi

Dirilis di bawah [Lisensi MIT](LICENSE) © 2026 Tim DRILLGUARD.
