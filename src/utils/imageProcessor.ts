/**
 * Utility to process images into height maps.
 */

export interface ImageProcessingResult {
  data: Float32Array;
  width: number;
  height: number;
}

export async function processImage(
  file: File,
  resolutionScale: number
): Promise<ImageProcessingResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not get canvas context'));
          return;
        }

        // Downscale
        const targetWidth = Math.floor(img.width / resolutionScale);
        const targetHeight = Math.floor(img.height / resolutionScale);
        canvas.width = targetWidth;
        canvas.height = targetHeight;

        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
        const pixels = imageData.data;
        const heightMap = new Float32Array(targetWidth * targetHeight);

        for (let i = 0; i < pixels.length; i += 4) {
          // Grayscale: Y = 0.299R + 0.587G + 0.114B
          const r = pixels[i];
          const g = pixels[i + 1];
          const b = pixels[i + 2];
          const gray = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
          heightMap[i / 4] = gray;
        }

        resolve({
          data: heightMap,
          width: targetWidth,
          height: targetHeight,
        });
      };
      img.onerror = reject;
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
