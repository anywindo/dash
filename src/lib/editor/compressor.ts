export async function compressToTransparentWebp(
  imageInput: Blob | string,
  maxSizeMb = 2
): Promise<Blob> {
  const maxSizeBytes = maxSizeMb * 1024 * 1024;

  const img = new Image();
  if (imageInput instanceof Blob) {
    img.src = URL.createObjectURL(imageInput);
  } else {
    img.src = imageInput;
  }

  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
  });

  if (imageInput instanceof Blob) {
    URL.revokeObjectURL(img.src);
  }

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is not available");
  }

  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;

  let quality = 0.9;
  let blob: Blob | null = null;

  for (let attempt = 0; attempt < 8; attempt++) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/webp", quality);
    });

    if (blob && blob.size <= maxSizeBytes) {
      break;
    }

    if (quality > 0.5) {
      quality -= 0.15;
    } else {
      canvas.width = Math.max(1, Math.round(canvas.width * 0.8));
      canvas.height = Math.max(1, Math.round(canvas.height * 0.8));
    }
  }

  if (!blob) {
    throw new Error("Failed to compress image to WebP");
  }

  return blob;
}
