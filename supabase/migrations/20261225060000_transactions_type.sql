-- Tandai transaksi sesi biasa vs cetak ulang agar keduanya tercatat di log transaksi
ALTER TABLE public.transactions
  ADD COLUMN transaction_type text NOT NULL DEFAULT 'session'
  CHECK (transaction_type IN ('session', 'reprint'));
