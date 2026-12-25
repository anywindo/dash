import test from "node:test";
import assert from "node:assert/strict";
import {
  COMMAND_TTL_MS,
  getStaleCommandCutoffIso,
  mergeHardwareSettingsPayload,
  resolveHeartbeatPaperCapacity,
  resolveHeartbeatPrintCount,
  wasEditedSinceLastHeartbeat,
} from "../src/lib/deviceSync.ts";
import {
  ALERT_COOLDOWN_MS,
  buildAlertWebhookPayload,
  evaluateDeviceAlerts,
} from "../src/lib/alerts.ts";
import {
  isWithinOperatingHours,
  resolveEffectiveMaintenance,
} from "../src/lib/deviceSchedule.ts";
import { resolveQrisChargeAmount } from "../src/lib/pricing.ts";
import { evaluateVoucher, normalizeVoucherCode } from "../src/lib/vouchers.ts";

test("mergeHardwareSettingsPayload keeps a pending branding save when a later command only updates printer settings", () => {
  const merged = mergeHardwareSettingsPayload(
    {
      brandingOptions: { welcomeAccentColor: "#d9a926" },
      printerSettings: { deviceName: "Old Printer" },
    },
    { printerSettings: { deviceName: "Brother" } }
  );
  assert.deepEqual(merged, {
    brandingOptions: { welcomeAccentColor: "#d9a926" },
    printerSettings: { deviceName: "Brother" },
  });
});

test("wasEditedSinceLastHeartbeat detects dashboard edits made after last heartbeat", () => {
  assert.equal(
    wasEditedSinceLastHeartbeat(null, "2026-12-25T03:00:00.000Z"),
    false
  );
  assert.equal(
    wasEditedSinceLastHeartbeat(
      "2026-12-25T03:00:00.000Z",
      "2026-12-25T03:00:00.500Z"
    ),
    false
  );
  assert.equal(
    wasEditedSinceLastHeartbeat(
      "2026-12-25T03:00:00.000Z",
      "2026-12-25T03:00:05.000Z"
    ),
    true
  );
});

test("resolveHeartbeatPrintCount protects dashboard reset from stale heartbeat", () => {
  // Normal increment when not edited on dashboard
  assert.equal(
    resolveHeartbeatPrintCount({
      currentPrintCount: 10,
      incomingPrintCount: 12,
      editedSinceLastHeartbeat: false,
    }),
    12
  );

  // Dashboard reset print_count to 0 after last heartbeat -> ignore stale >0
  assert.equal(
    resolveHeartbeatPrintCount({
      currentPrintCount: 0,
      incomingPrintCount: 42,
      editedSinceLastHeartbeat: true,
    }),
    undefined
  );

  // Reject invalid values
  assert.equal(
    resolveHeartbeatPrintCount({
      currentPrintCount: 0,
      incomingPrintCount: -1,
      editedSinceLastHeartbeat: false,
    }),
    undefined
  );
});

test("resolveHeartbeatPaperCapacity protects dashboard edit from stale heartbeat", () => {
  assert.equal(
    resolveHeartbeatPaperCapacity({
      currentPaperCapacity: 300,
      incomingPaperCapacity: 200,
      editedSinceLastHeartbeat: true,
    }),
    undefined
  );

  assert.equal(
    resolveHeartbeatPaperCapacity({
      currentPaperCapacity: 200,
      incomingPaperCapacity: 300,
      editedSinceLastHeartbeat: false,
    }),
    300
  );
});

test("getStaleCommandCutoffIso returns exact TTL offset", () => {
  const nowMs = Date.UTC(2026, 11, 25, 3, 20, 0);
  const cutoff = getStaleCommandCutoffIso(nowMs);
  assert.equal(new Date(cutoff).getTime(), nowMs - COMMAND_TTL_MS);
});

test("resolveQrisChargeAmount enforces tenant pricing and validates reprint fallback", () => {
  // Session always uses tenant default_price_idr
  assert.deepEqual(
    resolveQrisChargeAmount({
      transactionType: "session",
      defaultPriceIdr: 25000,
      tenantReprintPriceIdr: 10000,
      requestedAmountIdr: 1000,
    }),
    { ok: true, amountIdr: 25000 }
  );

  // Reprint enforces tenantReprintPriceIdr when configured
  assert.deepEqual(
    resolveQrisChargeAmount({
      transactionType: "reprint",
      defaultPriceIdr: 25000,
      tenantReprintPriceIdr: 10000,
      requestedAmountIdr: 1500,
    }),
    { ok: true, amountIdr: 10000 }
  );

  // Reprint falls back to requestedAmountIdr when tenantReprintPriceIdr is null
  assert.deepEqual(
    resolveQrisChargeAmount({
      transactionType: "reprint",
      defaultPriceIdr: 25000,
      tenantReprintPriceIdr: null,
      requestedAmountIdr: 15000,
    }),
    { ok: true, amountIdr: 15000 }
  );

  // Reject invalid reprint amounts
  assert.equal(
    resolveQrisChargeAmount({
      transactionType: "reprint",
      defaultPriceIdr: 25000,
      tenantReprintPriceIdr: null,
      requestedAmountIdr: 500,
    }).ok,
    false
  );
  assert.equal(
    resolveQrisChargeAmount({
      transactionType: "reprint",
      defaultPriceIdr: 25000,
      tenantReprintPriceIdr: null,
      requestedAmountIdr: 1500.5,
    }).ok,
    false
  );

  // Device-level price overrides take precedence over tenant defaults
  assert.deepEqual(
    resolveQrisChargeAmount({
      transactionType: "session",
      defaultPriceIdr: 25000,
      devicePriceOverrideIdr: 40000,
    }),
    { ok: true, amountIdr: 40000 }
  );
  assert.deepEqual(
    resolveQrisChargeAmount({
      transactionType: "reprint",
      defaultPriceIdr: 25000,
      tenantReprintPriceIdr: 10000,
      deviceReprintPriceOverrideIdr: 15000,
      requestedAmountIdr: 5000,
    }),
    { ok: true, amountIdr: 15000 }
  );
});

test("isWithinOperatingHours & resolveEffectiveMaintenance handle daytime and overnight schedules", () => {
  // 10:00 WIB = 03:00 UTC
  const wib1000 = Date.UTC(2026, 11, 25, 3, 0, 0);
  // 22:00 WIB = 15:00 UTC
  const wib2200 = Date.UTC(2026, 11, 25, 15, 0, 0);
  // 01:00 WIB = 18:00 UTC previous day
  const wib0100 = Date.UTC(2026, 11, 24, 18, 0, 0);

  assert.equal(
    isWithinOperatingHours({
      enabled: false,
      openTime: "09:00",
      closeTime: "21:00",
      nowMs: wib2200,
    }),
    true
  );

  assert.equal(
    isWithinOperatingHours({
      enabled: true,
      openTime: "09:00",
      closeTime: "21:00",
      nowMs: wib1000,
    }),
    true
  );
  assert.equal(
    isWithinOperatingHours({
      enabled: true,
      openTime: "09:00",
      closeTime: "21:00",
      nowMs: wib2200,
    }),
    false
  );

  // Overnight window 18:00 -> 02:00 WIB
  assert.equal(
    isWithinOperatingHours({
      enabled: true,
      openTime: "18:00",
      closeTime: "02:00",
      nowMs: wib0100,
    }),
    true
  );
  assert.equal(
    isWithinOperatingHours({
      enabled: true,
      openTime: "18:00",
      closeTime: "02:00",
      nowMs: wib1000,
    }),
    false
  );

  const scheduledClosed = resolveEffectiveMaintenance({
    maintenanceMode: false,
    operatingHoursEnabled: true,
    openTime: "09:00",
    closeTime: "21:00",
    nowMs: wib2200,
  });
  assert.equal(scheduledClosed.effectiveMaintenanceMode, true);
  assert.equal(scheduledClosed.closedBySchedule, true);
  assert.ok(scheduledClosed.effectiveMaintenanceMessage?.includes("09:00"));
});

test("evaluateDeviceAlerts detects hardware, paper, disk issues and respects cooldown", () => {
  const nowMs = Date.UTC(2026, 11, 25, 4, 0, 0);

  const alerts = evaluateDeviceAlerts({
    deviceName: "Booth A",
    cameraStatus: "error",
    printerStatus: "offline",
    printCount: 290,
    paperCapacity: 300,
    diskFreeMb: 512,
    lowPaperThreshold: 15,
    lastAlertAt: null,
    nowMs,
  });
  assert.equal(alerts.length, 4);

  // Within cooldown window -> suppressed
  const suppressed = evaluateDeviceAlerts({
    deviceName: "Booth A",
    cameraStatus: "error",
    printerStatus: "ready",
    printCount: 290,
    paperCapacity: 300,
    lastAlertAt: new Date(nowMs - ALERT_COOLDOWN_MS + 60_000).toISOString(),
    nowMs,
  });
  assert.equal(suppressed.length, 0);
});

test("buildAlertWebhookPayload formats Telegram, Discord, and generic webhooks", () => {
  const tg = buildAlertWebhookPayload({
    webhookUrl: "https://api.telegram.org/bot123:ABC/sendMessage",
    telegramChatId: "-100999",
    title: "Peringatan Kiosk",
    lines: ["Printer bermasalah"],
    tenantName: "Studio",
    deviceName: "Booth 1",
  });
  assert.equal(tg.chat_id, "-100999");
  assert.ok(String(tg.text).includes("Printer bermasalah"));

  const discord = buildAlertWebhookPayload({
    webhookUrl: "https://discord.com/api/webhooks/123/abc",
    title: "Peringatan Kiosk",
    lines: ["Kertas menipis"],
    tenantName: "Studio",
  });
  assert.ok(String(discord.content).includes("Kertas menipis"));

  const generic = buildAlertWebhookPayload({
    webhookUrl: "https://hooks.example.com/notify",
    title: "Peringatan Kiosk",
    lines: ["Disk penuh"],
    tenantName: "Studio",
  });
  assert.deepEqual(generic.alerts, ["Disk penuh"]);
});

test("normalizeVoucherCode & evaluateVoucher handle discounts, clamps, and guards", () => {
  assert.equal(normalizeVoucherCode("  snap 50 "), "SNAP50");

  const baseVoucher = {
    code: "PROMO1",
    discount_type: "percent" as const,
    discount_value: 50,
    max_uses: 5,
    used_count: 1,
    is_active: true,
    expires_at: null,
    device_id: null,
  };

  assert.deepEqual(
    evaluateVoucher({
      voucher: baseVoucher,
      baseAmountIdr: 30000,
      deviceUuid: "dev-1",
    }),
    { ok: true, discountIdr: 15000, finalAmountIdr: 15000, isFree: false }
  );

  // Free voucher
  assert.deepEqual(
    evaluateVoucher({
      voucher: { ...baseVoucher, discount_type: "free", discount_value: 0 },
      baseAmountIdr: 30000,
      deviceUuid: "dev-1",
    }),
    { ok: true, discountIdr: 30000, finalAmountIdr: 0, isFree: true }
  );

  // Remainder < Rp 1.000 clamps to free
  assert.deepEqual(
    evaluateVoucher({
      voucher: { ...baseVoucher, discount_type: "fixed", discount_value: 29500 },
      baseAmountIdr: 30000,
      deviceUuid: "dev-1",
    }),
    { ok: true, discountIdr: 30000, finalAmountIdr: 0, isFree: true }
  );

  // Guards: inactive, exhausted, expired, wrong device
  assert.equal(
    evaluateVoucher({
      voucher: { ...baseVoucher, is_active: false },
      baseAmountIdr: 30000,
      deviceUuid: "dev-1",
    }).ok,
    false
  );
  assert.equal(
    evaluateVoucher({
      voucher: { ...baseVoucher, used_count: 5 },
      baseAmountIdr: 30000,
      deviceUuid: "dev-1",
    }).ok,
    false
  );
  assert.equal(
    evaluateVoucher({
      voucher: {
        ...baseVoucher,
        expires_at: "2026-12-25T00:00:00.000Z",
      },
      baseAmountIdr: 30000,
      deviceUuid: "dev-1",
      nowMs: Date.UTC(2026, 11, 25, 1, 0, 0),
    }).ok,
    false
  );
  assert.equal(
    evaluateVoucher({
      voucher: { ...baseVoucher, device_id: "dev-2" },
      baseAmountIdr: 30000,
      deviceUuid: "dev-1",
    }).ok,
    false
  );
});
