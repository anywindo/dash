"use client";

import { useState } from "react";
import type { TenantRole } from "@/types/database";
import { Button } from "@/components/ui/button";
import {
  HigSettingsRow,
  HigSettingsSection,
} from "@/components/ui/hig-settings";
import { Input } from "@/components/ui/input";
import { Trash2, UserPlus, Users } from "lucide-react";

export interface TeamMemberItem {
  userId: string;
  email: string;
  role: TenantRole;
  createdAt: string;
}

export function TeamManager({
  initialMembers,
  currentUserId,
  currentRole,
}: {
  initialMembers: TeamMemberItem[];
  currentUserId: string;
  currentRole: TenantRole;
}) {
  const [members, setMembers] = useState<TeamMemberItem[]>(initialMembers);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<TenantRole>("admin");
  const [busy, setBusy] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const isOwner = currentRole === "owner";

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/tenant/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        member?: TeamMemberItem;
        error?: string;
      };
      if (!res.ok || !json.member) {
        throw new Error(json.error || "Gagal menambahkan anggota tim");
      }
      setMembers((prev) => [...prev, json.member!]);
      setEmail("");
      setRole("admin");
      setFeedback({
        type: "ok",
        text: `${json.member.email} berhasil ditambahkan sebagai ${json.member.role}.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text:
          err instanceof Error ? err.message : "Gagal menambahkan anggota tim",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(member: TeamMemberItem) {
    setRemovingId(member.userId);
    setFeedback(null);
    try {
      const res = await fetch(`/api/tenant/members/${member.userId}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Gagal menghapus anggota");
      }
      setMembers((prev) => prev.filter((m) => m.userId !== member.userId));
      setFeedback({
        type: "ok",
        text: `${member.email} dihapus dari tenant.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal menghapus anggota",
      });
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <HigSettingsSection
      title="Tim & Akses Tenant"
      footer={
        isOwner
          ? "Owner dapat mengundang admin baru atau menghapus akses anggota."
          : "Hanya owner yang dapat mengubah daftar anggota tim."
      }
    >
      {members.map((member) => (
        <HigSettingsRow
          key={member.userId}
          icon={<Users className="h-4 w-4" />}
          label={
            <span className="flex items-center gap-2">
              <span className="truncate">{member.email}</span>
              {member.userId === currentUserId && (
                <span className="text-[11px] font-semibold text-primary">
                  (Anda)
                </span>
              )}
            </span>
          }
          description={
            <span className="capitalize">Role: {member.role}</span>
          }
        >
          {isOwner && member.userId !== currentUserId && (
            <Button
              type="button"
              variant="dangerOutline"
              size="sm"
              disabled={removingId === member.userId}
              onClick={() => handleRemove(member)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus
            </Button>
          )}
        </HigSettingsRow>
      ))}

      {isOwner && (
        <HigSettingsRow stacked>
          {feedback && (
            <div
              className={
                feedback.type === "ok"
                  ? "alert alert-ok text-xs"
                  : "alert alert-error text-xs"
              }
            >
              {feedback.text}
            </div>
          )}

          <form
            onSubmit={handleInvite}
            className="flex flex-col gap-2 sm:flex-row sm:items-center"
          >
            <Input
              type="email"
              required
              placeholder="staff@studio.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="flex-1"
            />
            <select
              aria-label="Role anggota baru"
              value={role}
              onChange={(e) => setRole(e.target.value as TenantRole)}
              className="h-10 rounded-[8px] border border-input bg-background px-3 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="admin">Admin</option>
              <option value="owner">Owner</option>
            </select>
            <Button type="submit" disabled={busy} className="shrink-0">
              <UserPlus className="h-4 w-4" />
              {busy ? "Mengundang..." : "Tambah Anggota"}
            </Button>
          </form>
        </HigSettingsRow>
      )}
    </HigSettingsSection>
  );
}
