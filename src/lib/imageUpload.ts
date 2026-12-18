const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB per PRD Section 7

/**
 * Validates JPG/PNG file type and 2 MB limit, then compresses client-side
 * to keep stored proof/maintenance photos compact.
 */
export async function processKoslyImageUpload(
  file: File
): Promise<{ dataUrl: string; fileName: string }> {
  const validTypes = ["image/jpeg", "image/png"];
  if (!validTypes.includes(file.type)) {
    throw new Error("Gunakan foto berformat JPG atau PNG.");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error("Ukuran foto melebihi batas 2 MB.");
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca berkas gambar."));
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) {
        reject(new Error("Berkas gambar kosong."));
        return;
      }

      const img = new window.Image();
      img.onerror = () => resolve({ dataUrl: result, fileName: file.name });
      img.onload = () => {
        const maxSide = 1280;
        let { width, height } = img;
        if (width <= maxSide && height <= maxSide && file.size <= 500 * 1024) {
          resolve({ dataUrl: result, fileName: file.name });
          return;
        }
        const ratio = Math.min(maxSide / width, maxSide / height, 1);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({ dataUrl: result, fileName: file.name });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outputType = file.type === "image/png" ? "image/png" : "image/jpeg";
        resolve({
          dataUrl: canvas.toDataURL(outputType, 0.82),
          fileName: file.name,
        });
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}
