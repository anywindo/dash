"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center py-10">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-destructive/10 text-destructive">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <CardTitle className="text-lg">
            Terjadi Kesalahan Memuat Halaman
          </CardTitle>
          <CardDescription>
            {error.message ||
              "Tidak dapat memuat data dashboard saat ini. Silakan coba lagi."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={reset}>
            <RotateCcw className="h-4 w-4" />
            Coba Lagi
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard">Kembali ke Ringkasan</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
