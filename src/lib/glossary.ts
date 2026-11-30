export const GLOSSARY: Record<string, { term: string; plain: string }> = {
  rop: {
    term: 'ROP (Rate of Penetration)',
    plain: 'Kecepatan mata bor menembus batuan, dalam meter per jam. Makin tinggi biasanya makin produktif.',
  },
  wob: {
    term: 'WOB (Weight on Bit)',
    plain: 'Beban yang ditekankan ke mata bor, dalam ribuan pon-gaya (klbf).',
  },
  rpm: { term: 'RPM', plain: 'Jumlah putaran rangkaian bor per menit.' },
  torque: {
    term: 'Torsi',
    plain: 'Gaya puntir pada rangkaian bor (kft·lbf). Torsi yang naik tajam bisa menandakan pipa mulai tertahan.',
  },
  pump: {
    term: 'Tekanan pompa',
    plain: 'Tekanan lumpur pengeboran yang dipompa ke dalam sumur (psi). Turun mendadak bisa berarti fluida hilang ke formasi.',
  },
  flow: { term: 'Laju alir', plain: 'Volume lumpur yang dipompa per menit (gpm).' },
  npt: {
    term: 'NPT (Non-Productive Time)',
    plain: 'Waktu operasi yang tidak menambah kemajuan pengeboran, misalnya karena pipa terjepit atau peralatan rusak.',
  },
  mfpt: {
    term: 'MFPT (Mean First Passage Time)',
    plain: 'Perkiraan rata-rata waktu sampai operasi pertama kali masuk ke status NPT, dihitung dari pola perpindahan status.',
  },
  markov: {
    term: 'Rantai Markov',
    plain: 'Model peluang yang menganggap kondisi berikutnya hanya bergantung pada kondisi saat ini, bukan seluruh riwayatnya.',
  },
  ir: {
    term: 'Indeks Risiko NPT',
    plain: 'Peluang (0–100) operasi masuk NPT setidaknya sekali dalam horizon H ke depan.',
  },
  horizon: { term: 'Horizon H', plain: 'Rentang waktu ke depan yang dipakai untuk menghitung peluang NPT.' },
  mrm: {
    term: 'Markov Reward Model',
    plain: 'Memberi nilai biaya, diesel, dan CO₂ pada setiap status, lalu menjumlahkan nilai harapannya dari peluang status.',
  },
  recall: {
    term: 'Recall',
    plain: 'Dari semua NPT yang benar-benar terjadi, berapa persen yang berhasil diberi peringatan lebih dulu.',
  },
  precision: { term: 'Precision', plain: 'Dari semua peringatan yang terbit, berapa persen yang benar diikuti NPT.' },
  brier: {
    term: 'Brier score',
    plain: 'Rata-rata kuadrat selisih peluang prediksi dengan kejadian aktual. Makin kecil makin baik (0 = sempurna).',
  },
};
