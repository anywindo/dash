import crypto from "node:crypto";

export interface CloudinaryConfig {
  cloudName: string;
  uploadPreset: string;
  apiKey: string;
  apiSecret: string;
}

const MAX_FRAME_BYTES = 10 * 1024 * 1024; // 10 MB

export function getCloudinaryConfig(): CloudinaryConfig {
  return {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME?.trim() || "",
    uploadPreset: process.env.CLOUDINARY_UPLOAD_PRESET?.trim() || "",
    apiKey: process.env.CLOUDINARY_API_KEY?.trim() || "",
    apiSecret: process.env.CLOUDINARY_API_SECRET?.trim() || "",
  };
}

export function isCloudinaryConfigured(): boolean {
  const cfg = getCloudinaryConfig();
  return Boolean(cfg.cloudName && cfg.uploadPreset);
}

export function extractCloudinaryPublicId(imageUrl: string): string | null {
  if (!imageUrl || typeof imageUrl !== "string") return null;
  if (!imageUrl.includes("cloudinary.com")) return null;
  const match = imageUrl.match(/\/upload\/(?:v\d+\/)?(.+?)(?:\.[^.?#]+)?(?:\?.*)?$/);
  return match?.[1] || null;
}

export async function uploadFrameToCloudinary(
  dataUrl: string,
  folder: string
): Promise<string> {
  const cfg = getCloudinaryConfig();
  if (!cfg.cloudName || !cfg.uploadPreset) {
    throw new Error(
      "Konfigurasi Cloudinary belum lengkap (CLOUDINARY_CLOUD_NAME / CLOUDINARY_UPLOAD_PRESET)."
    );
  }

  const match = dataUrl.match(
    /^data:image\/(png|webp|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/
  );
  if (!match) {
    throw new Error("Format gambar frame tidak valid (harus PNG, WebP, atau JPEG base64).");
  }

  const base64Length = match[2].length;
  const approxBytes = Math.floor((base64Length * 3) / 4);
  if (approxBytes > MAX_FRAME_BYTES) {
    throw new Error("Ukuran gambar frame melebihi batas maksimal 10 MB.");
  }

  const formData = new FormData();
  formData.append("file", dataUrl);
  formData.append("upload_preset", cfg.uploadPreset);
  formData.append("folder", folder);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/image/upload`,
    {
      method: "POST",
      body: formData,
    }
  );

  const data = (await res.json().catch(() => ({}))) as {
    secure_url?: string;
    url?: string;
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(
      `Cloudinary Upload Error: ${data.error?.message || res.statusText}`
    );
  }

  const secureUrl = data.secure_url || data.url;
  if (!secureUrl) {
    throw new Error("Cloudinary tidak mengembalikan URL gambar.");
  }

  return secureUrl;
}

export async function deleteFrameFromCloudinary(
  imageUrl: string | null | undefined
): Promise<void> {
  if (!imageUrl) return;
  const publicId = extractCloudinaryPublicId(imageUrl);
  if (!publicId) return;

  const cfg = getCloudinaryConfig();
  if (!cfg.cloudName || !cfg.apiKey || !cfg.apiSecret) {
    return;
  }

  try {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signaturePayload = `public_id=${publicId}&timestamp=${timestamp}${cfg.apiSecret}`;
    const signature = crypto
      .createHash("sha1")
      .update(signaturePayload)
      .digest("hex");

    const formData = new FormData();
    formData.append("public_id", publicId);
    formData.append("api_key", cfg.apiKey);
    formData.append("timestamp", timestamp);
    formData.append("signature", signature);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/image/destroy`,
      {
        method: "POST",
        body: formData,
      }
    );

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.warn("[cloudinary] delete failed:", res.status, text.slice(0, 200));
    }
  } catch (err) {
    console.warn("[cloudinary] delete error:", err);
  }
}
