import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractCloudinaryPublicId } from "../src/lib/cloudinary.ts";
import {
  buildKioskSyncTemplatesPayload,
  isValidUuid,
  selectTemplatesForDevice,
  validateTemplatePayload,
} from "../src/lib/templates.ts";
import type { TenantTemplate } from "../src/types/database.ts";

describe("validateTemplatePayload", () => {
  it("accepts a valid template payload and normalizes fields", () => {
    const res = validateTemplatePayload({
      name: "  Wedding Strip  ",
      presetId: "strip-51x152",
      width: 602,
      height: 1795,
      dpi: 300,
      backgroundColor: "#f8fafc",
      slots: [
        { id: "s1", name: "Slot 1", x: 40, y: 80, width: 500, height: 400 },
      ],
      tags: ["wedding", "wedding", "minimal", "  "],
      sync_mode: "selected",
      target_device_ids: [
        "11111111-1111-1111-1111-111111111111",
        "not-a-uuid",
      ],
    });

    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.data.name, "Wedding Strip");
      assert.equal(res.data.background_color, "#f8fafc");
      assert.deepEqual(res.data.tags, ["wedding", "minimal"]);
      assert.deepEqual(res.data.target_device_ids, [
        "11111111-1111-1111-1111-111111111111",
      ]);
      assert.equal(res.data.slots[0].width, 500);
    }
  });

  it("rejects templates with no slots or invalid sync_mode", () => {
    const noSlots = validateTemplatePayload({ name: "Empty", slots: [] });
    assert.equal(noSlots.ok, false);

    const badSync = validateTemplatePayload({
      name: "Bad Sync",
      slots: [{ id: "s1", x: 10, y: 10, width: 100, height: 100 }],
      sync_mode: "invalid",
    });
    assert.equal(badSync.ok, false);
  });
});

describe("selectTemplatesForDevice & buildKioskSyncTemplatesPayload", () => {
  const baseTpl: TenantTemplate = {
    id: "tpl-1",
    tenant_id: "tenant-1",
    created_by: "user-1",
    name: "Test Template",
    description: "Desc",
    preset_id: "strip-51x152",
    dpi: 300,
    width: 602,
    height: 1795,
    bleed: 2,
    background_color: "#ffffff",
    slots: [{ id: "s1", x: 40, y: 80, width: 500, height: 400 }],
    layers: [],
    frame_image_url: "https://res.cloudinary.com/demo/image/upload/v1/frame.webp",
    tags: ["test"],
    theme: "General",
    color_style: "Light",
    is_active: true,
    sync_mode: "all",
    target_device_ids: [],
    created_at: "2026-12-26T00:00:00.000Z",
    updated_at: "2026-12-26T00:00:00.000Z",
  };

  it("filters templates by active status and sync_mode", () => {
    const list: TenantTemplate[] = [
      baseTpl,
      { ...baseTpl, id: "tpl-2", is_active: false },
      { ...baseTpl, id: "tpl-3", sync_mode: "none" },
      {
        ...baseTpl,
        id: "tpl-4",
        sync_mode: "selected",
        target_device_ids: ["dev-a"],
      },
      {
        ...baseTpl,
        id: "tpl-5",
        sync_mode: "selected",
        target_device_ids: ["dev-b"],
      },
    ];

    const forDevA = selectTemplatesForDevice(list, "dev-a");
    assert.deepEqual(
      forDevA.map((t) => t.id),
      ["tpl-1", "tpl-4"]
    );
  });

  it("formats kiosk sync payload with managedByDash flag", () => {
    const payload = buildKioskSyncTemplatesPayload([baseTpl]);
    assert.equal(payload.length, 1);
    assert.equal(payload[0].managedByDash, true);
    assert.equal(payload[0].owner_id, "local");
    assert.equal(
      payload[0].frameImage,
      "https://res.cloudinary.com/demo/image/upload/v1/frame.webp"
    );
    assert.deepEqual(payload[0].layers, []);
  });

  it("includes layers in kiosk sync payload and validates UUIDs", () => {
    const withLayers: TenantTemplate = {
      ...baseTpl,
      layers: [{ id: "layer-1", type: "text", text: "Hello" }],
    };
    const payload = buildKioskSyncTemplatesPayload([withLayers]);
    assert.deepEqual(payload[0].layers, [
      { id: "layer-1", type: "text", text: "Hello" },
    ]);

    assert.equal(
      isValidUuid("11111111-1111-1111-1111-111111111111"),
      true
    );
    assert.equal(isValidUuid("legacy-local-123"), false);
    assert.equal(isValidUuid(null), false);
  });
});

describe("extractCloudinaryPublicId", () => {
  it("extracts public_id from versioned and unversioned Cloudinary URLs", () => {
    assert.equal(
      extractCloudinaryPublicId(
        "https://res.cloudinary.com/mycloud/image/upload/v1735123456/ibooth/templates/user1/abc123.webp"
      ),
      "ibooth/templates/user1/abc123"
    );
    assert.equal(
      extractCloudinaryPublicId(
        "https://res.cloudinary.com/mycloud/image/upload/sample.png"
      ),
      "sample"
    );
    assert.equal(
      extractCloudinaryPublicId("https://cdn.example.com/frame.webp"),
      null
    );
  });
});
