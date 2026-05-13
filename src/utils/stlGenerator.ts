/**
 * Utility to generate an STL file from a height map.
 */

export interface STLMeshOptions {
  maxHeight: number;
  baseThickness: number;
  invert: boolean;
}

export function generateSTL(
  data: Float32Array,
  width: number,
  height: number,
  options: STLMeshOptions
): Blob {
  const { maxHeight, baseThickness, invert } = options;
  const faces: number[][] = [];
  const vertices: number[][] = [];

  // 1. Generate vertices
  // Grid vertices for the top surface
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      let val = data[idx];
      if (invert) val = 1.0 - val;
      
      vertices.push([x, y, val * maxHeight + baseThickness]);
    }
  }

  // 2. Generate faces (Triangles) for the top surface
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const i0 = y * width + x;
      const i1 = y * width + (x + 1);
      const i2 = (y + 1) * width + x;
      const i3 = (y + 1) * width + (x + 1);

      // Top face
      faces.push([i0, i1, i2]);
      faces.push([i1, i3, i2]);
    }
  }

  // 3. Add base and side walls if baseThickness > 0
  if (baseThickness > 0) {
    const bottomStartIdx = vertices.length;
    // Bottom vertices
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        vertices.push([x, y, 0]);
      }
    }

    // Bottom faces
    for (let y = 0; y < height - 1; y++) {
      for (let x = 0; x < width - 1; x++) {
        const i0 = bottomStartIdx + y * width + x;
        const i1 = bottomStartIdx + y * width + (x + 1);
        const i2 = bottomStartIdx + (y + 1) * width + x;
        const i3 = bottomStartIdx + (y + 1) * width + (x + 1);

        // Bottom face (inverted normals)
        faces.push([i0, i2, i1]);
        faces.push([i1, i2, i3]);
      }
    }

    // Side walls
    // Top & Bottom edges
    for (let x = 0; x < width - 1; x++) {
      const t0 = x;
      const t1 = x + 1;
      const b0 = bottomStartIdx + x;
      const b1 = bottomStartIdx + x + 1;
      faces.push([t0, b0, t1]);
      faces.push([t1, b0, b1]);

      const t2 = (height - 1) * width + x;
      const t3 = (height - 1) * width + x + 1;
      const b2 = bottomStartIdx + (height - 1) * width + x;
      const b3 = bottomStartIdx + (height - 1) * width + x + 1;
      faces.push([t2, t3, b2]);
      faces.push([t3, b3, b2]);
    }

    // Left & Right edges
    for (let y = 0; y < height - 1; y++) {
      const t0 = y * width;
      const t1 = (y + 1) * width;
      const b0 = bottomStartIdx + y * width;
      const b1 = bottomStartIdx + (y + 1) * width;
      faces.push([t0, t1, b0]);
      faces.push([t1, b1, b0]);

      const t2 = y * width + (width - 1);
      const t3 = (y + 1) * width + (width - 1);
      const b2 = bottomStartIdx + y * width + (width - 1);
      const b3 = bottomStartIdx + (y + 1) * width + (width - 1);
      faces.push([t2, b2, t3]);
      faces.push([t3, b2, b3]);
    }
  }

  // Generate Binary STL
  // Header: 80 bytes
  const header = new ArrayBuffer(80);
  const facetCount = faces.length;
  // Size: 80 (header) + 4 (count) + count * (4*3 normal + 4*3*3 coords + 2 attribute)
  // Each facet: 12 (normal) + 36 (vertices) + 2 (padding) = 50 bytes
  const bufferSize = 84 + facetCount * 50;
  const buffer = new ArrayBuffer(bufferSize);
  const view = new DataView(buffer);

  // Write facet count
  view.setUint32(80, facetCount, true);

  let offset = 84;
  for (const face of faces) {
    // Normal (0,0,0) - let slicers calculate
    view.setFloat32(offset, 0, true);
    view.setFloat32(offset + 4, 0, true);
    view.setFloat32(offset + 8, 0, true);
    offset += 12;

    // Vertices
    for (const vIdx of face) {
      const v = vertices[vIdx];
      view.setFloat32(offset, v[0], true);
      view.setFloat32(offset + 4, v[1], true);
      view.setFloat32(offset + 8, v[2], true);
      offset += 12;
    }

    // Attribute byte count
    view.setUint16(offset, 0, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'application/sla' });
}
