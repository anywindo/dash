import type { LegalDocumentSlug } from "@/lib/legal";
import { LEGAL_EFFECTIVE_LABEL, LEGAL_OPERATOR } from "@/lib/legal";

export interface LegalSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface LegalDocumentContent {
  slug: LegalDocumentSlug;
  title: string;
  description: string;
  sections: LegalSection[];
}

const operatorLine = `${LEGAL_OPERATOR.name}, bagian dari ${LEGAL_OPERATOR.affiliation} (${LEGAL_OPERATOR.website})`;

export const LEGAL_DOCUMENT_CONTENT: Record<
  LegalDocumentSlug,
  LegalDocumentContent
> = {
  terms: {
    slug: "terms",
    title: "Syarat & Ketentuan Layanan",
    description: `Berlaku sejak ${LEGAL_EFFECTIVE_LABEL} untuk pendaftaran dan penggunaan akun tenant ${LEGAL_OPERATOR.service}.`,
    sections: [
      {
        heading: "1. Para pihak dan penerimaan",
        paragraphs: [
          `Syarat ini mengatur penggunaan ${LEGAL_OPERATOR.service}, dasbor operasional mesin photobooth iBooth, yang diselenggarakan oleh ${operatorLine}.`,
          "Dengan membuat akun tenant, Anda menyatakan telah membaca Syarat & Ketentuan, Kebijakan Privasi, Kebijakan Cookie, dan Perjanjian Pemrosesan Data, serta menyetujui seluruh dokumen tersebut. Jika Anda mendaftar untuk suatu usaha, Anda menyatakan berwenang mengikat usaha itu.",
        ],
      },
      {
        heading: "2. Kelayakan akun",
        bullets: [
          "Pendaftar harus berusia minimal 18 tahun dan cakap melakukan perbuatan hukum.",
          "Satu pendaftaran membuat akun pemilik dan tenant pertama untuk usaha yang Anda daftarkan.",
          "Anda wajib memberikan email yang aktif dan nama usaha yang benar.",
          "Anda bertanggung jawab menjaga kerahasiaan password dan aktivitas yang terjadi melalui akun Anda.",
        ],
      },
      {
        heading: "3. Layanan yang disediakan",
        paragraphs: [
          "iBooth Dash membantu tenant memantau perangkat kiosk, mengatur harga sesi, voucher, branding, syarat tamu, template, transaksi, dan tautan unduh hasil foto. Ketersediaan fitur mengikuti konfigurasi perangkat dan layanan pihak ketiga yang terhubung.",
        ],
      },
      {
        heading: "4. Tanggung jawab tenant",
        bullets: [
          "Menetapkan harga, durasi sesi, konten layar, dan syarat yang ditampilkan kepada tamu photobooth.",
          "Memastikan pengoperasian mesin, kamera, printer, dan lokasi usaha mematuhi hukum yang berlaku, termasuk persetujuan tamu dan, jika tamu adalah anak, persetujuan orang tua atau wali.",
          "Menjaga kredensial pembayaran Midtrans milik tenant. Pembayaran sesi diproses melalui akun pembayaran tenant, bukan sebagai dana yang ditahan oleh iBooth.",
          "Menangani pertanyaan tamu, pembatalan, dan pengembalian dana atas sesi photobooth yang dijual tenant.",
          "Menggunakan layanan hanya untuk usaha photobooth yang sah dan tidak melanggar hak pihak lain.",
        ],
      },
      {
        heading: "5. Penggunaan yang dilarang",
        bullets: [
          "Mengakses akun, perangkat, atau data tenant lain tanpa hak.",
          "Mengunggah atau menampilkan konten melanggar hukum, menyesatkan, atau melanggar privasi.",
          "Menggunakan kamera, snapshot, atau hasil foto untuk pengawasan terselubung atau tujuan di luar sesi yang disetujui tamu.",
          "Mengganggu keamanan, ketersediaan, atau integritas layanan, termasuk percobaan melewati pembatasan akses.",
          "Menyalahgunakan tautan unduh foto, voucher, atau perintah jarak jauh ke perangkat.",
        ],
      },
      {
        heading: "6. Pembayaran sesi tamu",
        paragraphs: [
          "Nominal yang ditagihkan kepada tamu mengikuti harga yang ditetapkan tenant, kecuali ada harga khusus pada mesin. Status pembayaran bergantung pada penyedia pembayaran yang dikonfigurasi tenant, termasuk Midtrans.",
          "iBooth Dash mencatat transaksi untuk operasional tenant. iBooth tidak menjadi penjual sesi photobooth dan tidak menerima dana tamu, kecuali ada perjanjian tertulis terpisah.",
          "Biaya layanan platform, jika diberlakukan di kemudian hari, akan diberitahukan sebelum mulai berlaku.",
        ],
      },
      {
        heading: "7. Konten dan kekayaan intelektual",
        paragraphs: [
          "Perangkat lunak, merek, dan antarmuka iBooth tetap milik penyelenggara atau pemberi lisensinya. Tenant tetap memiliki konten usahanya, termasuk template, logo, dan materi yang diunggah.",
          "Tenant memberi iBooth izin terbatas untuk menyimpan dan menampilkan konten tersebut semata-mata agar layanan dapat berjalan.",
        ],
      },
      {
        heading: "8. Ketersediaan dan perubahan",
        paragraphs: [
          "Layanan bergantung pada perangkat tenant, jaringan, dan penyedia pihak ketiga. Pemeliharaan, gangguan, atau perubahan fitur dapat terjadi. Kami akan berupaya menjaga layanan tetap dapat digunakan untuk operasional tenant.",
          "Kami dapat memperbarui syarat ini. Versi yang berlaku ditampilkan pada halaman dokumen. Jika perubahan bersifat material, penggunaan layanan setelah pemberitahuan berarti Anda menerima versi terbaru, atau Anda dapat berhenti menggunakan layanan.",
        ],
      },
      {
        heading: "9. Penangguhan dan pengakhiran",
        paragraphs: [
          "Kami dapat menangguhkan akun atau perangkat jika terdapat pelanggaran syarat, risiko keamanan, atau kewajiban hukum. Tenant dapat berhenti menggunakan layanan dan meminta penutupan akun melalui kontak penyelenggara.",
          "Setelah akun ditutup, data diproses sesuai Kebijakan Privasi dan kewajiban penyimpanan yang masih berlaku.",
        ],
      },
      {
        heading: "10. Batasan tanggung jawab",
        paragraphs: [
          "Sejauh diizinkan hukum, iBooth tidak bertanggung jawab atas kerugian tidak langsung, kehilangan pendapatan usaha tenant, atau gangguan yang berasal dari perangkat, jaringan, atau penyedia pembayaran tenant.",
          "Tanggung jawab penyelenggara atas layanan dibatasi pada kerugian langsung yang terbukti timbul karena kesalahan penyelenggara, dengan tetap menghormati hak yang tidak dapat dikesampingkan menurut hukum Indonesia.",
        ],
      },
      {
        heading: "11. Hukum yang berlaku",
        paragraphs: [
          "Syarat ini tunduk pada hukum Republik Indonesia. Perselisihan diselesaikan terlebih dahulu secara musyawarah. Jika tidak tercapai, penyelesaian dilakukan melalui pengadilan yang berwenang di Indonesia.",
        ],
      },
      {
        heading: "12. Kontak",
        paragraphs: [
          `Pertanyaan tentang syarat ini dapat disampaikan melalui ${LEGAL_OPERATOR.website}.`,
        ],
      },
    ],
  },
  privacy: {
    slug: "privacy",
    title: "Kebijakan Privasi",
    description: `Berlaku sejak ${LEGAL_EFFECTIVE_LABEL}. Disusun dengan memperhatikan Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi.`,
    sections: [
      {
        heading: "1. Pengendali data",
        paragraphs: [
          `Untuk data akun tenant dan operasional layanan, pengendali data pribadi adalah ${operatorLine}.`,
          "Untuk data tamu photobooth yang dikumpulkan melalui mesin tenant, tenant adalah pengendali data. iBooth memproses data itu atas instruksi tenant sebagaimana diatur dalam Perjanjian Pemrosesan Data.",
        ],
      },
      {
        heading: "2. Data yang diproses",
        bullets: [
          "Data akun: email, password yang disimpan penyedia autentikasi dalam bentuk terlindungi, nama usaha, dan peran anggota tim.",
          "Data persetujuan: versi dokumen hukum, waktu persetujuan, dan konfirmasi usia.",
          "Data perangkat: identitas mesin, status kamera dan printer, jumlah cetak, kapasitas kertas, konfigurasi perangkat, serta snapshot uji kamera jika tenant menjalankan tes kamera.",
          "Data transaksi: order, nominal, status pembayaran, waktu, dan payload notifikasi penyedia pembayaran yang diperlukan untuk rekonsiliasi.",
          "Data hasil foto: foto, strip, video, atau GIF sesi yang tenant aktifkan untuk dibagikan, beserta tautan unduh.",
          "Data teknis: alamat IP, log permintaan, cookie sesi, dan hasil verifikasi keamanan saat masuk atau mendaftar.",
          "Data notifikasi: URL webhook atau identitas chat yang tenant isi untuk peringatan operasional.",
        ],
      },
      {
        heading: "3. Tujuan pemrosesan",
        bullets: [
          "Membuat dan mengamankan akun tenant serta keanggotaan tim.",
          "Menjalankan dasbor, sinkronisasi perangkat, dan perintah operasional.",
          "Mencatat transaksi, voucher, dan status pembayaran sesi.",
          "Menyediakan tautan unduh hasil foto selama masa berlaku tautan.",
          "Mencegah penyalahgunaan, memenuhi kewajiban hukum, dan menangani permintaan dukungan.",
        ],
      },
      {
        heading: "4. Dasar pemrosesan",
        paragraphs: [
          "Data akun diproses untuk melaksanakan perjanjian layanan setelah Anda menyetujui dokumen pendaftaran. Data keamanan dan pencegahan penyalahgunaan diproses untuk kepentingan sah penyelenggaraan layanan. Data yang diwajibkan hukum diproses untuk memenuhi kewajiban tersebut.",
          "Pemrosesan data tamu dilakukan atas instruksi tenant. Tenant wajib memiliki dasar yang sah, termasuk pemberitahuan dan persetujuan tamu bila disyaratkan.",
        ],
      },
      {
        heading: "5. Pihak yang membantu pemrosesan",
        paragraphs: [
          "Kami menggunakan penyedia yang diperlukan agar layanan berjalan, antara lain infrastruktur aplikasi, basis data dan autentikasi, penyimpanan berkas, verifikasi keamanan, serta penyedia pembayaran yang dipilih tenant. Penyedia itu hanya menerima data yang dibutuhkan untuk tugasnya.",
        ],
        bullets: [
          "Supabase untuk autentikasi dan penyimpanan data operasional.",
          "Vercel untuk hosting aplikasi dasbor.",
          "Cloudflare, termasuk Turnstile dan penyimpanan objek, untuk keamanan akses dan berkas hasil foto.",
          "Cloudinary untuk berkas template bila fitur itu digunakan.",
          "Midtrans untuk pemrosesan pembayaran pada akun merchant tenant.",
        ],
      },
      {
        heading: "6. Penyimpanan dan penghapusan",
        bullets: [
          "Data akun disimpan selama akun aktif dan selama diperlukan untuk kewajiban hukum atau penyelesaian sengketa.",
          "Tautan hasil foto sesi berlaku 24 jam, kecuali masa berlaku lain tercatat pada sesi tersebut.",
          "Snapshot uji kamera disimpan sebagai bagian dari status perangkat sampai diganti oleh tes berikutnya atau perangkat dilepas.",
          "Catatan transaksi disimpan untuk operasional dan rekonsiliasi tenant.",
        ],
      },
      {
        heading: "7. Transfer data",
        paragraphs: [
          "Sebagian penyedia infrastruktur dapat memproses data di luar Indonesia. Jika transfer itu terjadi, kami menggunakannya hanya untuk menjalankan layanan dan dengan perlindungan yang sesuai untuk data yang dikirim.",
        ],
      },
      {
        heading: "8. Hak subjek data",
        paragraphs: [
          "Sesuai peraturan pelindungan data pribadi, Anda dapat meminta akses, perbaikan, penghapusan, penarikan persetujuan, atau informasi tentang pemrosesan data akun Anda, sepanjang hak itu berlaku.",
          `Permintaan dapat diajukan melalui ${LEGAL_OPERATOR.website} atau dari akun tenant yang bersangkutan. Tamu photobooth mengajukan permintaan data sesi kepada tenant yang mengoperasikan mesin, dan tenant dapat meminta bantuan iBooth untuk data yang diproses melalui layanan.`,
        ],
      },
      {
        heading: "9. Anak",
        paragraphs: [
          "Akun tenant tidak ditujukan untuk orang di bawah 18 tahun. Jika mesin photobooth digunakan oleh anak, tenant wajib memperoleh persetujuan orang tua atau wali sebelum mengambil atau membagikan foto.",
        ],
      },
      {
        heading: "10. Keamanan",
        paragraphs: [
          "Kami menerapkan pembatasan akses akun, verifikasi keamanan saat autentikasi, dan enkripsi kredensial pembayaran yang disimpan untuk tenant. Tidak ada sistem yang sepenuhnya bebas risiko, sehingga Anda juga wajib menjaga password dan akses perangkat.",
        ],
      },
      {
        heading: "11. Perubahan kebijakan",
        paragraphs: [
          "Kebijakan ini dapat diperbarui. Tanggal berlaku dan versi tercantum pada halaman ini. Perubahan material akan diberitahukan melalui layanan atau saat masuk berikutnya.",
        ],
      },
    ],
  },
  cookies: {
    slug: "cookies",
    title: "Kebijakan Cookie",
    description: `Berlaku sejak ${LEGAL_EFFECTIVE_LABEL} untuk ${LEGAL_OPERATOR.service}.`,
    sections: [
      {
        heading: "1. Apa yang digunakan",
        paragraphs: [
          "iBooth Dash memakai cookie dan penyimpanan lokal yang diperlukan agar Anda dapat masuk, menjaga sesi, memilih tenant aktif, dan mengingat preferensi tampilan. Layanan ini tidak memakai cookie iklan.",
        ],
      },
      {
        heading: "2. Cookie dan penyimpanan yang dipakai",
        bullets: [
          "Cookie sesi autentikasi untuk menjaga status masuk dan melindungi akses dasbor.",
          "Cookie tenant aktif agar dasbor membuka usaha yang terakhir dipilih.",
          "Penyimpanan lokal tema terang atau gelap.",
          "Penyimpanan lokal email, hanya jika Anda memilih ingat email saat masuk.",
          "Cookie atau penyimpanan dari verifikasi keamanan Cloudflare Turnstile saat masuk, daftar, atau reset password.",
        ],
      },
      {
        heading: "3. Tujuan",
        paragraphs: [
          "Cookie sesi dan keamanan diperlukan untuk menyediakan layanan yang Anda minta. Preferensi tampilan dan ingat email dipakai hanya jika Anda mengaktifkannya di perangkat Anda.",
        ],
      },
      {
        heading: "4. Pengendalian",
        paragraphs: [
          "Anda dapat menghapus cookie dan penyimpanan lokal melalui pengaturan peramban. Menghapus cookie sesi akan mengeluarkan Anda dari dasbor. Menonaktifkan penyimpanan yang diperlukan dapat membuat masuk atau pendaftaran gagal.",
        ],
      },
      {
        heading: "5. Perubahan",
        paragraphs: [
          "Jika jenis cookie berubah secara material, kebijakan ini akan diperbarui dan versi barunya ditampilkan pada halaman ini.",
        ],
      },
    ],
  },
  "data-processing": {
    slug: "data-processing",
    title: "Perjanjian Pemrosesan Data",
    description: `Berlaku sejak ${LEGAL_EFFECTIVE_LABEL} antara tenant dan penyelenggara ${LEGAL_OPERATOR.service}.`,
    sections: [
      {
        heading: "1. Peran para pihak",
        paragraphs: [
          "Tenant adalah pengendali data pribadi tamu photobooth, termasuk foto, video, dan data sesi yang dikumpulkan melalui mesin tenant.",
          `${LEGAL_OPERATOR.name} bertindak sebagai prosesor untuk data tamu yang diproses melalui iBooth Dash, penyimpanan hasil foto, dan sinkronisasi perangkat. Untuk data akun tenant, iBooth bertindak sebagai pengendali sebagaimana dijelaskan dalam Kebijakan Privasi.`,
        ],
      },
      {
        heading: "2. Instruksi pemrosesan",
        paragraphs: [
          "iBooth memproses data tamu hanya untuk menyediakan fitur yang diaktifkan tenant, seperti pencatatan transaksi, unggah hasil sesi, tautan unduh, dan dukungan operasional perangkat. Pemrosesan mengikuti konfigurasi dan perintah yang diberikan tenant melalui dasbor atau aplikasi kiosk.",
        ],
      },
      {
        heading: "3. Kewajiban tenant",
        bullets: [
          "Memberikan pemberitahuan privasi dan syarat kepada tamu sebelum sesi, termasuk melalui layar syarat kiosk.",
          "Memperoleh persetujuan yang sah, termasuk persetujuan orang tua atau wali jika tamu adalah anak.",
          "Menetapkan apakah hasil foto dibagikan, diunduh, atau dihapus sesuai operasional usahanya.",
          "Tidak menginstruksikan pemrosesan yang melanggar hukum atau hak tamu.",
          "Menjadi pihak yang pertama menanggapi permintaan tamu terkait data sesi.",
        ],
      },
      {
        heading: "4. Kewajiban prosesor",
        bullets: [
          "Memproses data tamu hanya sesuai instruksi tenant dan untuk menjalankan layanan.",
          "Membatasi akses pada sistem dan personel yang membutuhkan data untuk operasional layanan.",
          "Mewajibkan penyedia pihak ketiga yang membantu pemrosesan menjaga kerahasiaan data.",
          "Membantu tenant menanggapi permintaan hak subjek data sejauh data tersebut berada dalam layanan.",
          "Memberitahu tenant tanpa penundaan yang tidak wajar jika mengetahui insiden yang berdampak pada data tamu dalam layanan.",
        ],
      },
      {
        heading: "5. Jenis data tamu",
        bullets: [
          "Hasil foto, strip, video, atau GIF sesi yang diunggah untuk dibagikan.",
          "Pengenal sesi, tautan unduh, dan masa berlaku tautan.",
          "Data transaksi sesi yang diperlukan untuk memastikan pembayaran sebelum sesi atau cetak ulang.",
          "Snapshot uji kamera, jika tenant menjalankan pemeriksaan kamera dari dasbor.",
        ],
      },
      {
        heading: "6. Subprosesor",
        paragraphs: [
          "Tenant menyetujui penggunaan penyedia infrastruktur yang tercantum dalam Kebijakan Privasi untuk hosting, autentikasi, penyimpanan berkas, dan keamanan. Penyedia pembayaran memproses data pembayaran pada akun merchant tenant.",
        ],
      },
      {
        heading: "7. Pengembalian dan penghapusan",
        paragraphs: [
          "Tautan hasil foto sesi pada umumnya berakhir setelah 24 jam. Setelah akun tenant ditutup atau tenant meminta penghapusan, data tamu yang masih tersimpan dalam layanan akan dihapus atau dikembalikan sesuai kemampuan layanan, kecuali penyimpanan masih diwajibkan oleh hukum.",
        ],
      },
      {
        heading: "8. Masa berlaku",
        paragraphs: [
          "Perjanjian ini berlaku selama tenant menggunakan layanan dan selama iBooth masih menyimpan data tamu atas nama tenant. Ketentuan kerahasiaan tetap berlaku setelah pemrosesan berakhir.",
        ],
      },
    ],
  },
};

export function getLegalDocument(
  slug: LegalDocumentSlug
): LegalDocumentContent {
  return LEGAL_DOCUMENT_CONTENT[slug];
}
