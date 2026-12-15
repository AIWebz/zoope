/*
 * Live portrait, all on-device.
 *
 * Animates the user's real camera photo instead of a synthetic face. The 478
 * face landmarks (with depth) plus a grid over the rest of the frame form a
 * triangle mesh textured with the photo. The face gets its measured depth and
 * the head a rounded shape, so when the head turns, nods and tilts, near parts
 * (nose, cheeks) move more than far ones, as on a real camera. The jaw drops
 * and the lips part while speaking, the eyelids blink, the eyes make small
 * saccades, the shoulders breathe, and a light sensor grain makes it read as
 * live video. When nothing moves, the picture is exactly the photo.
 */
import * as THREE from '../vendor/three/three.module.js';

const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152,
  148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const IRIS = [[468, 469, 470, 471, 472], [473, 474, 475, 476, 477]];
const UPPER_LIP = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308];
const LOWER_LIP_INNER = [95, 88, 178, 87, 14, 317, 402, 318, 324];
const INNER_LIP_LOOP = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
const EYES = [
  { upper: [246, 161, 160, 159, 158, 157, 173], lower: [7, 163, 144, 145, 153, 154, 155] },
  { upper: [466, 388, 387, 386, 385, 384, 398], lower: [249, 390, 373, 374, 380, 381, 382] }
];

/* MediaPipe's own triangle layout of its 468 face points (from FaceLandmarker.FACE_LANDMARKS_TESSELATION),
   made to deform smoothly; it has holes at the eyes and mouth. */
const FACE_TESS = '34,127,139,34,127,234,34,139,156,127,139,162,0,11,37,0,11,267,0,37,164,11,37,72,120,231,232,37,39,72,37,39,167,39,72,73,121,128,232,47,121,128,128,232,233,69,104,105,67,69,104,67,69,108,171,175,199,148,171,175,50,101,118,50,101,205,101,118,119,39,40,73,39,40,92,40,73,74,9,151,337,9,108,151,48,115,131,48,115,219,115,131,220,194,204,211,40,74,185,40,185,186,42,80,183,42,80,81,42,183,184,80,183,191,40,92,186,92,186,216,118,229,230,202,212,214,18,83,201,17,18,83,17,18,313,17,83,84,61,76,146,61,76,184,29,30,160,29,30,224,30,160,161,56,157,173,56,173,190,106,194,204,135,192,214,165,203,206,98,165,203,21,71,162,21,68,71,45,51,134,4,45,51,23,24,144,23,24,229,23,144,145,77,91,146,50,187,205,187,205,207,200,201,208,18,200,201,18,200,421,91,106,182,106,182,194,90,91,181,91,181,182,84,85,180,17,84,85,36,203,206,140,148,171,140,148,176,39,92,165,189,193,244,193,244,245,28,158,159,161,246,247,3,196,236,3,196,197,54,68,104,8,168,193,8,168,417,117,228,229,31,117,228,55,189,193,55,189,221,97,98,99,97,98,165,97,99,242,98,99,240,47,126,217,47,100,121,47,100,126,100,126,142,79,166,218,79,218,237,166,218,219,26,154,155,49,131,209,135,136,150,135,136,138,135,150,169,52,53,223,52,53,63,53,223,224,51,134,236,45,134,220,140,170,211,140,170,176,67,108,109,43,106,204,43,91,106,43,91,146,119,120,230,120,230,231,130,226,247,52,63,105,20,238,242,46,70,156,62,78,96,62,78,191,46,53,63,46,53,225,46,63,70,34,143,227,34,143,156,34,227,234,111,117,123,44,125,237,19,125,141,19,44,125,205,206,216,22,153,154,36,142,203,36,100,142,36,100,101,57,202,212,20,60,99,20,60,166,60,99,240,20,99,242,28,157,158,113,226,247,35,113,226,35,113,124,27,159,160,202,204,210,202,210,214,204,210,211,113,225,247,46,113,225,46,113,124,43,202,204,62,76,77,62,76,183,76,77,146,62,77,96,123,137,177,116,123,137,116,137,227,38,41,72,38,41,81,41,72,73,129,142,203,64,98,240,64,98,129,49,102,129,64,102,129,49,64,102,49,64,129,41,73,74,207,212,216,207,212,214,42,74,184,74,184,185,169,170,211,149,170,176,66,69,105,66,69,107,6,122,168,6,122,196,6,168,351,122,168,193,123,147,187,123,147,177,147,187,213,77,90,91,77,90,96,55,65,107,55,65,221,89,90,180,89,90,96,90,180,181,100,101,120,100,120,121,63,104,105,93,137,227,93,227,234,85,86,179,15,85,86,49,129,209,86,87,178,14,86,87,8,55,193,8,9,55,8,9,285,9,55,107,22,23,145,22,23,230,22,145,153,88,89,179,88,89,96,89,179,180,6,196,197,88,95,96,138,172,215,136,138,172,58,172,215,48,219,235,3,195,197,3,51,236,3,51,195,43,61,146,175,199,396,171,199,208,38,81,82,110,144,163,52,65,66,52,65,222,65,66,107,52,66,105,69,107,108,108,109,151,48,64,235,64,235,240,126,209,217,126,129,209,126,129,142,35,111,226,35,111,143,50,123,187,50,117,118,50,117,123,52,222,223,125,141,241,65,221,222,195,197,248,7,25,33,7,25,110,25,33,130,44,220,237,70,71,139,71,139,162,70,139,156,122,193,245,33,130,247,150,169,170,174,188,196,174,196,236,2,97,167,2,97,141,141,241,242,37,164,167,12,38,72,13,38,82,63,68,104,63,68,71,92,206,216,92,165,206,198,209,217,198,217,236,97,165,167,115,218,219,115,218,220,218,220,237,112,133,243,112,133,155,112,243,244,238,239,241,238,241,242,135,169,214,133,173,190,133,190,243,32,171,208,125,237,241,86,178,179,85,179,180,84,180,181,83,84,181,83,181,182,83,182,201,93,132,137,132,137,177,62,183,191,76,183,184,61,184,185,57,61,185,57,185,186,57,186,212,186,212,216,187,207,214,237,239,241,79,237,239,1,4,44,1,4,274,4,44,45,32,194,201,32,194,211,32,201,208,138,213,215,59,166,219,59,219,235,2,94,141,2,94,370,59,75,166,59,75,235,75,235,240,24,110,144,24,110,228,24,228,229,25,130,226,23,229,230,22,230,231,22,26,154,22,26,231,26,231,232,26,112,155,26,112,232,112,232,233,189,190,243,189,190,221,189,243,244,56,190,221,28,56,157,28,56,221,28,221,222,27,28,159,27,28,222,27,222,223,27,29,160,27,29,223,29,223,224,30,224,225,30,225,247,79,238,239,20,79,238,20,79,166,60,75,240,60,75,166,147,177,215,147,213,215,112,233,244,233,244,245,128,233,245,114,128,188,128,188,245,174,217,236,114,174,188,114,174,217,131,198,209,131,134,220,131,134,198,134,198,236,58,132,177,58,177,215,35,124,143,124,143,156,7,110,163,25,110,228,356,368,389,11,267,302,349,350,452,269,302,303,343,357,412,277,343,357,277,343,437,357,453,465,357,452,453,297,332,333,152,175,377,175,377,396,347,348,450,330,348,349,330,347,348,270,304,409,270,303,304,9,336,337,278,279,360,278,279,294,279,360,429,262,418,431,262,418,421,304,408,409,310,407,415,270,409,410,422,430,434,313,314,405,17,314,315,17,313,314,306,307,375,260,388,466,260,387,388,286,414,441,286,398,414,335,406,418,406,418,421,335,418,424,364,367,416,367,416,433,364,416,434,327,358,423,251,284,298,284,298,333,251,298,301,4,5,51,4,5,281,253,373,374,307,320,321,307,320,325,320,321,405,307,321,375,425,427,436,411,427,434,411,425,427,18,313,421,321,405,406,320,404,405,16,17,315,16,17,85,425,426,436,266,425,426,369,377,400,369,377,396,322,391,426,269,391,393,269,322,391,417,464,465,257,386,387,257,258,386,257,258,442,260,466,467,399,419,456,284,332,333,8,285,417,340,346,352,261,340,346,261,340,446,261,346,448,285,413,417,285,413,441,327,328,460,329,355,371,392,438,439,256,341,382,256,341,452,420,429,437,360,420,429,364,394,434,379,394,395,364,379,394,283,444,445,283,443,444,275,363,440,262,369,431,262,369,396,297,337,338,273,321,375,273,321,335,349,451,452,349,450,451,342,446,467,282,293,334,458,461,462,276,353,383,308,324,325,276,300,383,293,300,301,276,293,300,345,372,447,345,352,366,340,345,352,340,345,372,1,19,44,1,19,274,19,274,354,248,281,456,256,381,382,252,256,381,252,256,451,199,200,428,199,200,208,266,330,425,329,330,349,266,329,330,266,329,371,273,287,422,273,287,291,273,422,424,287,422,432,250,328,462,258,286,384,258,286,441,286,384,398,258,384,385,265,353,372,265,342,353,265,342,446,257,259,387,257,259,443,424,430,431,276,342,353,276,342,445,273,335,424,292,307,325,345,366,447,271,303,304,271,302,303,266,423,426,266,371,423,294,455,460,278,294,455,279,294,358,279,294,331,271,272,304,271,272,311,272,304,408,427,432,436,427,432,434,272,407,408,394,430,431,394,430,434,369,395,400,369,395,431,299,333,334,351,417,465,168,351,417,280,352,411,280,411,425,319,320,325,319,320,404,295,296,336,319,403,404,348,349,450,293,298,333,293,298,301,293,333,334,323,447,454,15,16,85,15,16,315,15,315,316,279,358,429,14,15,86,14,15,316,14,316,317,9,285,336,329,349,350,252,380,381,252,374,380,318,402,403,6,197,419,318,319,403,318,319,325,364,365,367,364,365,379,365,367,397,367,397,435,344,438,439,344,438,440,5,195,281,287,291,409,273,291,375,199,396,428,268,271,311,268,271,302,268,311,312,254,339,373,254,339,448,339,373,390,282,296,334,347,449,450,346,347,449,264,447,454,296,299,336,296,299,334,299,336,337,10,151,338,278,439,455,292,407,415,358,371,423,355,358,371,355,358,429,280,346,352,280,346,347,282,442,443,19,94,141,19,94,370,295,441,442,248,419,456,197,248,419,255,263,359,255,359,446,263,359,467,274,275,440,274,440,457,300,368,383,351,412,465,351,412,419,263,466,467,301,368,389,378,395,400,378,379,395,322,426,436,2,164,167,2,164,393,370,461,462,0,164,267,164,267,393,11,12,302,11,12,72,12,268,302,12,13,38,12,13,268,13,268,312,300,301,368,391,423,426,355,429,437,327,391,423,326,327,391,326,327,328,326,391,393,438,440,457,341,362,382,341,362,463,457,459,461,362,414,463,262,396,428,354,457,461,316,402,403,315,403,404,314,404,405,313,406,421,313,405,406,361,366,401,306,407,408,291,408,409,287,410,432,287,409,410,410,432,436,411,416,434,411,416,433,264,368,383,309,438,457,309,457,459,352,376,411,352,376,401,376,401,435,4,275,281,4,274,275,262,421,428,294,327,460,294,327,358,367,433,435,289,439,455,326,370,462,2,326,393,2,326,370,305,455,460,254,448,449,255,261,446,255,261,448,253,449,450,252,450,451,256,451,452,341,453,464,341,452,453,413,463,464,413,414,441,413,414,463,258,441,442,257,442,443,259,443,444,260,445,467,260,444,445,342,445,467,458,459,461,250,458,462,250,458,459,289,392,439,289,290,392,289,290,305,290,328,460,376,433,435,250,290,328,250,290,392,341,463,464,453,464,465,357,412,465,399,412,419,343,399,437,343,399,412,360,363,420,360,363,440,399,437,456,363,420,456,288,401,435,353,372,383,255,339,448,249,255,339,249,255,263,249,339,390,33,246,247,362,398,414,120,121,232,47,114,128,47,114,217,67,103,104,148,152,175,118,119,230,101,119,120,9,107,108,48,49,131,48,49,64,30,161,247,182,194,201,135,138,192,138,192,213,98,129,203,21,54,68,5,51,195,205,207,216,36,205,206,39,165,167,54,103,104,31,111,117,31,111,226,53,224,225,32,140,171,32,140,211,46,124,156,78,95,96,63,70,71,116,143,227,111,116,123,111,116,143,36,101,205,43,57,202,43,57,61,41,42,74,41,42,81,169,210,211,169,210,214,88,178,179,117,118,229,10,109,151,44,45,220,122,188,196,122,188,245,149,150,170,187,192,214,187,192,213,97,141,242,25,31,226,25,31,228,264,356,454,264,356,368,267,269,302,267,269,393,350,357,452,277,350,357,297,299,333,297,299,337,280,330,347,280,330,425,269,270,303,269,270,322,151,337,338,278,344,360,278,344,439,344,360,440,418,424,431,272,310,407,272,310,311,270,322,410,322,410,436,422,432,434,291,306,408,291,306,375,259,260,387,259,260,444,251,301,389,275,281,363,253,254,373,253,254,449,200,421,428,321,335,406,314,315,404,413,417,464,258,385,386,346,448,449,326,328,462,277,355,437,277,329,350,277,329,355,309,392,438,282,283,293,282,283,443,281,363,456,359,446,467,292,308,325,292,308,415,276,283,293,276,283,445,264,372,447,264,372,383,274,354,457,19,354,370,422,424,430,292,306,307,292,306,407,352,366,401,279,331,358,294,331,358,394,395,431,6,351,419,376,411,433,285,295,441,285,295,336,323,366,447,315,316,403,316,317,402,252,253,374,252,253,450,318,324,325,288,397,435,195,248,281,282,295,296,282,295,442,265,340,446,265,340,372,354,370,461,420,437,456,323,361,366,289,305,455,250,309,459,250,309,392,290,305,460,288,361,401'.split(',').map(Number);

/* Bowyer–Watson Delaunay triangulation of 2D points; returns index triples. */
function delaunay(pts) {
  const n = pts.length, big = 1e5;
  const all = pts.concat([[-big, -big], [big, -big], [0, big]]);
  const circum = (a, b, c) => {
    const [ax, ay] = all[a], [bx, by] = all[b], [cx, cy] = all[c];
    const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
    const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d;
    const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
    return { a, b, c, x: ux, y: uy, r2: (ax - ux) * (ax - ux) + (ay - uy) * (ay - uy) };
  };
  let tris = [circum(n, n + 1, n + 2)];
  for (let i = 0; i < n; i++) {
    const [px, py] = all[i], edges = [], keep = [];
    for (const tr of tris) {
      const dx = px - tr.x, dy = py - tr.y;
      if (dx * dx + dy * dy <= tr.r2) edges.push([tr.a, tr.b], [tr.b, tr.c], [tr.c, tr.a]);
      else keep.push(tr);
    }
    // boundary edges are the ones that appear exactly once
    const count = new Map(), key = (e) => Math.min(e[0], e[1]) * 1e6 + Math.max(e[0], e[1]);
    edges.forEach((e) => count.set(key(e), (count.get(key(e)) || 0) + 1));
    edges.forEach((e) => { if (count.get(key(e)) === 1) keep.push(circum(e[0], e[1], i)); });
    tris = keep;
  }
  return tris.filter((t) => t.a < n && t.b < n && t.c < n).map((t) => [t.a, t.b, t.c]);
}

export function has(face) { return !!(face && face.portrait && face.portrait.pts && face.portrait.pts.length >= 468); }
export function supported() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function insidePolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

/* Builds the deformable mesh for a portrait. Cached per photo. */
const cache = new Map();
async function build(P) {
  const key = P.photo.length + ':' + P.photo.slice(-48) + (P.mouth ? ':m' + P.mouth.photo.length : '');
  if (cache.has(key)) return cache.get(key);
  const [img, maskImg, mouthImg] = await Promise.all([loadImage(P.photo), P.mask ? loadImage(P.mask) : null,
    P.mouth ? loadImage(P.mouth.photo).catch(() => null) : null]);
  const W = P.w, H = P.h, lm = P.pts, n = lm.length;

  // person mask sampler (1 = person), bilinear
  let person = () => 1;
  if (maskImg) {
    const c = document.createElement('canvas');
    c.width = maskImg.width; c.height = maskImg.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(maskImg, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data, mw = c.width, mh = c.height;
    person = (x, y) => {
      const fx = clamp(x / W * mw - 0.5, 0, mw - 1), fy = clamp(y / H * mh - 0.5, 0, mh - 1);
      const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(mw - 1, x0 + 1), y1 = Math.min(mh - 1, y0 + 1), tx = fx - x0, ty = fy - y0;
      const v = (xx, yy) => d[(yy * mw + xx) * 4] / 255;
      return (v(x0, y0) * (1 - tx) + v(x1, y0) * tx) * (1 - ty) + (v(x0, y1) * (1 - tx) + v(x1, y1) * tx) * ty;
    };
  }

  // face geometry
  const oval = FACE_OVAL.map((i) => lm[i]);
  const faceL = lm[234][0], faceR = lm[454][0], faceW = faceR - faceL;
  const faceCx = (faceL + faceR) / 2, top = lm[10][1], chin = lm[152][1], faceH = chin - top;
  const ovalCx = oval.reduce((s, p) => s + p[0], 0) / oval.length, ovalCy = oval.reduce((s, p) => s + p[1], 0) / oval.length;

  // head ellipse from the measured outline (hair included), or from the face
  const hd = P.head;
  const headTop = hd ? Math.min(hd.top, top - faceH * 0.15) : top - faceH * 0.45;
  const headL = hd ? Math.min(hd.left, faceL) : faceL - faceW * 0.08, headR = hd ? Math.max(hd.right, faceR) : faceR + faceW * 0.08;
  const hcx = faceCx, hrx = Math.max(faceW * 0.55, (headR - headL) / 2);
  const hcy = (headTop + chin) / 2, hry = (chin - headTop) / 2;
  const hrz = hrx * 0.95;
  const ellZ = (x, y) => { const u = (x - hcx) / hrx, v = (y - hcy) / hry; return -hrz * Math.sqrt(Math.max(0, 1 - u * u - v * v)); };

  // landmark depth, shifted so the face outline sits on the head shape
  const offs = FACE_OVAL.map((i) => ellZ(lm[i][0], lm[i][1]) - lm[i][2]).sort((a, b) => a - b);
  const zOff = offs[offs.length >> 1];

  // points: landmarks, rings around the face, then a grid over the rest of the frame
  const pts = lm.map((p) => [p[0], p[1]]);
  const ringIdx = [];
  [1.12, 1.3].forEach((sc) => {
    oval.forEach((p) => {
      const x = ovalCx + (p[0] - ovalCx) * sc, y = ovalCy + (p[1] - ovalCy) * sc;
      if (x > 1 && x < W - 1 && y > 1 && y < H - 1) { ringIdx.push(pts.length); pts.push([x, y]); }
    });
  });
  const grown = oval.map((p) => [ovalCx + (p[0] - ovalCx) * 1.4, ovalCy + (p[1] - ovalCy) * 1.4]);
  const step = Math.max(W, H) / 44;
  const gx = Math.ceil(W / step), gy = Math.ceil(H / step);
  for (let j = 0; j <= gy; j++) {
    for (let i = 0; i <= gx; i++) {
      const x = Math.min(W, i * W / gx), y = Math.min(H, j * H / gy);
      const edge = i === 0 || j === 0 || i === gx || j === gy;
      if (!edge && insidePolygon(x, y, grown)) continue;
      pts.push([x, y]);
    }
  }
  // Delaunay can leave near-flat slivers (three points almost in a line). When their corners move
  // differently (lips, jaw, nose depth), a sliver stretches into a smeared dark wedge; drop them: the photo
  // drawn behind the mesh fills the hairline gap they leave.
  const tris = delaunay(pts).filter(([a, b, c]) => {
    const A = pts[a], B = pts[b], C = pts[c];
    const area = Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1])) / 2;
    const L = Math.max(Math.hypot(B[0] - A[0], B[1] - A[1]), Math.hypot(C[0] - B[0], C[1] - B[1]), Math.hypot(A[0] - C[0], A[1] - C[1]));
    return L < 3 || 2 * area / L >= 0.9;
  });
  const N = pts.length;

  // per-vertex depth and motion weights
  const z = new Float32Array(N), headW = new Float32Array(N), jawW = new Float32Array(N), bodyW = new Float32Array(N);
  const neckEnd = chin + faceH * 0.55;
  for (let i = 0; i < N; i++) {
    const [x, y] = pts[i];
    if (i < n) { z[i] = lm[i][2] + zOff; headW[i] = 1; continue; }
    const pr = smooth(0.15, 0.6, person(x, y));
    const u = (x - hcx) / (hrx * 1.08), v = (y - hcy) / (hry * 1.08), e = Math.sqrt(u * u + v * v);
    let w = 1 - smooth(0.92, 1.18, e);
    // below the chin the neck takes part of the head's turn
    if (y > chin) w = Math.max(w * (1 - smooth(chin, neckEnd, y)), (1 - smooth(chin, neckEnd, y)) * (1 - smooth(0.6, 1.0, Math.abs(x - hcx) / hrx)));
    headW[i] = w * pr;
    z[i] = e < 1 ? ellZ(x, y) * pr : 0;
    bodyW[i] = y > chin ? smooth(chin, neckEnd + faceH * 0.3, y) * pr : 0;
  }

  // jaw: lower lip and chin follow the jaw; corners partly; upper lip lifts a hair
  const UPPER = new Set(UPPER_LIP), LOWER_IN = new Set(LOWER_LIP_INNER), UPPER_INNER = new Set([191, 80, 81, 82, 13, 312, 311, 310, 415]);
  const mouthY = (lm[13][1] + lm[14][1]) / 2;
  for (let i = 0; i < n; i++) {
    const [x, y] = lm[i];
    // the upper lip lifts a little as the mouth opens (more at its inner edge, showing the upper teeth); the
    // corners go about a third of the way down with the jaw
    if (UPPER.has(i)) { jawW[i] = (i === 61 || i === 291 || i === 78 || i === 308) ? 0.35 : UPPER_INNER.has(i) ? -0.16 : -0.08; continue; }
    if (!LOWER_IN.has(i) && y <= mouthY + 0.5) continue;
    const wx = 1 - Math.pow((x - lm[1][0]) / (faceW * 0.55), 2);
    const t = clamp((y - mouthY) / (chin - mouthY), 0, 1);
    jawW[i] = Math.max(0, wx) * (0.7 + 0.3 * t);
  }
  // around the jaw (rings, neck): fade from the nearest jaw-line landmark
  const jawLine = FACE_OVAL.filter((i) => lm[i][1] > mouthY);
  for (let i = n; i < N; i++) {
    const [x, y] = pts[i];
    if (y <= mouthY) continue;
    let best = 1e9, bw = 0;
    jawLine.forEach((k) => { const d = Math.hypot(x - lm[k][0], y - lm[k][1]); if (d < best) { best = d; bw = jawW[k]; } });
    jawW[i] = bw * (1 - smooth(0, faceH * 0.45, best));
  }

  // eyes: points inside an eye (iris) and its upper lid close toward the lower lid
  const eyes = EYES.map((e, k) => {
    const lowerY = e.lower.reduce((s, i) => s + lm[i][1], 0) / e.lower.length;
    const upperY = e.upper.reduce((s, i) => s + lm[i][1], 0) / e.upper.length;
    const loop = e.upper.concat(e.lower.slice().reverse()).map((i) => lm[i]);
    const xs = loop.map((p) => p[0]);
    return { upper: e.upper, lower: e.lower, iris: IRIS[k], lowerY, upperY, loop, width: Math.max(...xs) - Math.min(...xs) };
  });

  const out = {
    img, W, H, pts, tris, z, headW, jawW, bodyW, n, N, faceH, faceW, faceCx, chin, top: headTop, eyes,
    mouthImg, mouthPts: mouthImg ? P.mouth : null,
    pivot: [faceCx, (lm[234][1] + lm[454][1]) / 2, hrz * 0.35],
    mouthOpenInPhoto: lm[14][1] - lm[13][1] > faceH * 0.02,
    cheeks: [lm[205], lm[425]],
    browSet: new Set([70, 63, 105, 66, 107, 55, 65, 52, 53, 46, 300, 293, 334, 296, 336, 285, 295, 282, 283, 276]),
    mouthC: [(lm[61][0] + lm[291][0]) / 2, (lm[13][1] + lm[14][1]) / 2], mouthW: Math.abs(lm[291][0] - lm[61][0])
  };
  cache.set(key, out);
  return out;
}

/* Vertex and fragment shaders: unlit photo with a touch of sensor grain. */
const VERT = `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = `
  uniform sampler2D map; uniform float time; uniform float grain; uniform float expo; uniform float vig;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec4 c = texture2D(map, vUv);
    float g = hash(gl_FragCoord.xy + fract(time) * 117.0) - 0.5;
    // a webcam's look: its auto-exposure breathes a little, and the lens darkens toward the edges
    vec3 rgb = c.rgb * expo * mix(1.0, 0.86, vig * smoothstep(0.42, 0.9, distance(vUv, vec2(0.5))));
    gl_FragColor = vec4(rgb + g * grain, c.a);
    #include <colorspace_fragment>
  }`;

/*
 * Renders a live portrait into `canvas` (replaced by a WebGL canvas while it
 * runs). opts: { frame: 'head' | 'bust', onReady(info), onError(err),
 * direct: render into `canvas` itself at opts.size [w, h] (for streaming) }.
 * Returns stop().
 */
export function attach(canvas, face, getLevel, opts = {}) {
  let stopped = false, raf = 0, timer = 0, renderer = null, ro = null;
  const direct = !!opts.direct, id = canvas.id;
  const gl = direct ? canvas : document.createElement('canvas');
  if (!direct) {
    gl.className = canvas.className;
    gl.style.cssText = canvas.style.cssText;
    gl.setAttribute('aria-label', 'Live avatar');
    canvas.style.display = 'none';
    canvas.id = id + '-2d';
    gl.id = id;
    canvas.after(gl);
  }
  gl.dataset.portrait = '1';

  const stop = () => {
    stopped = true;
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    if (ro) ro.disconnect();
    if (renderer) { renderer.dispose(); renderer.forceContextLoss(); }
    if (direct) return;
    gl.remove();
    canvas.id = id;
    canvas.style.display = '';
  };
  // rAF stops in background tabs; a stream must keep producing frames, so fall back to a timer there.
  // Chrome also slows a background tab's timers to about once a second, which would freeze the avatar
  // (and its mouth) for the meeting; so a streaming avatar can also be driven by canvas.__zoopeTick(),
  // which the meeting tab calls from a clock that isn't slowed (its incoming voice audio).
  let pendingFn = null, lastFrameAt = 0;
  const runPending = () => {
    const f = pendingFn;
    if (!f) return;
    pendingFn = null; clearTimeout(timer); cancelAnimationFrame(raf);
    lastFrameAt = performance.now();
    f(lastFrameAt);
  };
  const schedule = (fn) => {
    pendingFn = fn;
    if (direct && document.hidden) timer = setTimeout(runPending, 1000 / 30);
    else raf = requestAnimationFrame(runPending);
  };
  if (direct) canvas.__zoopeTick = () => { if (pendingFn && performance.now() - lastFrameAt > 28) runPending(); };

  build(face.portrait).then((M) => {
    if (stopped) return;
    renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, alpha: false, preserveDrawingBuffer: !!opts.preserve });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x18181b, 1);
    const scene = new THREE.Scene();

    const tex = new THREE.Texture(M.img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = 4;
    tex.needsUpdate = true;

    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(M.N * 3), uv = new Float32Array(M.N * 2);
    M.pts.forEach((p, i) => { uv[i * 2] = p[0] / M.W; uv[i * 2 + 1] = 1 - p[1] / M.H; });
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(M.tris.flat());
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, time: { value: 0 }, grain: { value: 0.022 }, expo: { value: 1 }, vig: { value: 1 } },
      vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide
    });
    scene.add(new THREE.Mesh(geo, mat));
    // the layers behind it draw first and don't claim depth, so the main mesh always covers them
    const mat2 = mat.clone();
    mat2.uniforms = mat.uniforms;
    mat2.depthWrite = false;
    // behind it, the same moving points in MediaPipe's own face layout: where the main mesh leaves a hairline
    // gap (a dropped sliver), the face shows through, moving with everything else
    const geo2 = new THREE.BufferGeometry();
    geo2.setAttribute('position', geo.attributes.position);
    geo2.setAttribute('uv', geo.attributes.uv);
    geo2.setIndex(FACE_TESS);
    const under = new THREE.Mesh(geo2, mat2);
    under.renderOrder = -1;
    under.frustumCulled = false; // it shares the moving points, so its own bounds are never updated
    scene.add(under);
    // and the photo itself, flat, behind both, as the last resort
    const back = new THREE.Mesh(new THREE.PlaneGeometry(M.W, M.H), mat2);
    back.position.set(M.W / 2, -M.H / 2, -3000);
    back.renderOrder = -2;
    scene.add(back);

    // inside of the mouth: drawn on a small canvas each frame, shown on a quad over the lips
    const mc = document.createElement('canvas');
    const mctx = mc.getContext('2d');
    const mtex = new THREE.CanvasTexture(mc);
    mtex.colorSpace = THREE.SRGBColorSpace;
    const mgeo = new THREE.PlaneGeometry(1, 1);
    const mmat = new THREE.ShaderMaterial({
      uniforms: { map: { value: mtex }, time: { value: 0 }, grain: { value: 0.022 }, expo: { value: 1 }, vig: { value: 0 } },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false
    });
    const mquad = new THREE.Mesh(mgeo, mmat);
    mquad.renderOrder = 2;
    mquad.visible = false;
    scene.add(mquad);

    const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -5000, 5000);
    camera.position.z = 1000;

    // framing: a crop of the photo with the canvas's aspect, never past its edges
    const resize = () => {
      const w = direct ? opts.size[0] : gl.clientWidth || 320, h = direct ? opts.size[1] : gl.clientHeight || 240;
      if (direct) renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      const aspect = w / h;
      let vh = opts.frame === 'head' ? Math.min(M.H, (M.chin - M.top) * 1.9) : M.H;
      let vw = vh * aspect;
      if (vw > M.W) { vw = M.W; vh = vw / aspect; }
      const cy = opts.frame === 'head' ? (M.top + M.chin) / 2 + (M.chin - M.top) * 0.08 : M.H / 2;
      // bust: when the photo is taller than the view (a square or portrait photo in a wide video), keep
      // the whole head in view, with a little room above the hair, rather than cropping the middle
      const y0 = opts.frame === 'head' ? clamp(cy - vh / 2, 0, Math.max(0, M.H - vh))
        : clamp(M.top - (M.chin - M.top) * 0.3, 0, Math.max(0, M.H - vh));
      const x0 = clamp(M.faceCx - vw / 2, 0, Math.max(0, M.W - vw));
      camera.left = x0; camera.right = x0 + vw; camera.top = -y0; camera.bottom = -(y0 + vh);
      camera.updateProjectionMatrix();
    };
    if (!direct) { ro = new ResizeObserver(resize); ro.observe(gl); }
    resize();

    // animation state
    let lastNow = 0, sylAmp = 1, inSyl = false, smileS = 0, idleSmile = 0, nextMood = 0, thinkS = 0, listenS = 0, nextListen = 0;
    let nextPose = 0, poseT = [0, 0, 0], poseC = [0, 0, 0], poseV = [0, 0, 0], browS = 0, browT = 0;
    let mouthV = 0, swayPh = Math.random() * 10;
    let mouth = 0, wide = 0, wideS = 0, roundS = 0, teethS = 0, blinkAt = performance.now() + 1600, nextSacc = 0, gaze = [0, 0], gazeT = [0, 0];
    let nod = 0, nodV = 0, lastLevel = 0, talkT = 0;
    const cur = new Float32Array(M.N * 2);
    const [px, py, pz] = M.pivot;

    // 2D deformation (jaw, lips, lids, eyes) in photo space, then head rotation with depth
    const UPPER_SET = new Set(UPPER_LIP);
    // the lower lip (inner and outer edge): rises toward the upper teeth for "f", "v", "s"
    const LOWER_SET = new Set(LOWER_LIP_INNER.concat([146, 91, 181, 84, 17, 314, 405, 321, 375]));
    let asymS = 0, asymT = 0;
    const deform = (open, blink) => {
      const drop = M.faceH * 0.052 * Math.pow(Math.max(0, open), 1.1);
      const [mcx, mcy] = M.mouthC, mw = M.mouthW;
      // lips: spread for "ee", pulled in and pushed out for "oo", upper lip lifted off the teeth for "f"/"s"
      // and the corners draw in a little as the jaw drops, as real lips do
      const sx = 0.17 * wideS - 0.32 * roundS - 0.05 * Math.min(1, open);
      for (let i = 0; i < M.N; i++) {
        let x = M.pts[i][0], y = M.pts[i][1];
        const jw = M.jawW[i];
        // real jaws open a touch unevenly, and the side changes now and then
        if (jw) y += drop * jw * (1 + 0.1 * asymS * clamp((x - M.mouthC[0]) / (M.mouthW * 0.5), -1, 1)) * (LOWER_SET.has(i) ? 1 - 0.45 * teethS : 1);
        if (i < M.n) {
          const dx = (x - mcx) / (mw * 1.15), dy = (y - mcy) / (mw * 0.85), d = Math.sqrt(dx * dx + dy * dy);
          if (d < 1) {
            const f = 1 - smooth(0.35, 1, d);
            x = mcx + (x - mcx) * (1 + sx * f);
            // corners rise a little with a spread, and the lips purse vertically when rounded
            const corner = Math.abs(x - mcx) / (mw * 0.5);
            y -= M.faceH * 0.012 * wideS * f * corner * corner;
            y += (y - mcy) * 0.25 * roundS * f * (1 - corner * 0.6);
            if (UPPER_SET.has(i)) y -= M.faceH * 0.012 * teethS * f;
            // a smile: corners pulled up and out
            if (smileS > 0.01) { x = mcx + (x - mcx) * (1 + 0.07 * smileS * f); y -= M.faceH * 0.024 * smileS * f * corner * corner; }
          }
          // ...and the cheeks rise with it
          if (smileS > 0.01) for (const c of M.cheeks) {
            const cd = Math.hypot(x - c[0], y - c[1]) / (M.faceW * 0.2);
            if (cd < 1) y -= M.faceH * 0.012 * smileS * (1 - smooth(0.2, 1, cd));
          }
        }
        if (M.browSet && M.browSet.has(i)) y -= M.faceH * 0.02 * (M.browLift || 0);
        cur[i * 2] = x; cur[i * 2 + 1] = y;
      }
      M.eyes.forEach((e) => {
        // smiling eyes: the lower lid rises a touch
        if (smileS > 0.01) e.lower.forEach((i) => { cur[i * 2 + 1] -= M.faceH * 0.008 * smileS; });
        const close = 0.92 * blink;
        e.upper.forEach((i) => { cur[i * 2 + 1] = e.lowerY - (e.lowerY - M.pts[i][1]) * (1 - close); });
        e.iris.forEach((i) => {
          cur[i * 2] = M.pts[i][0] + gaze[0] * e.width;
          cur[i * 2 + 1] = e.lowerY - (e.lowerY - (M.pts[i][1] + gaze[1] * e.width)) * (1 - close);
        });
      });
    };

    const frame = (now) => {
      if (stopped) return;
      const s = now / 1000;
      // the voice gives a mouth shape ({ open, wide, round, teeth }) or just a level
      const raw = getLevel ? getLevel() : 0;
      const sh = raw && typeof raw === 'object' ? raw : { open: raw || 0, wide: wide * 0.4, round: 0, teeth: 0 };
      const dt = Math.min(0.1, Math.max(0.001, (now - (lastNow || now)) / 1000)); lastNow = now;
      // natural speech: the jaw opens in ~45 ms and closes in ~90 ms, the lips reshape a bit slower
      // than the jaw (coarticulation), and each syllable opens a slightly different amount
      const target = Math.min(1, Math.max(sh.open || 0, (sh.teeth || 0) * 0.22)) * sylAmp;
      const ease = (tau) => 1 - Math.exp(-dt / tau);
      const w0 = target > mouth ? 34 : 24; // natural frequency: opening is quicker than closing
      // small sub-steps keep the spring stable when frames are slow (background tabs, busy CPU)
      for (let rem = dt; rem > 1e-6; rem -= 0.008) {
        const h = Math.min(rem, 0.008);
        mouthV += ((target - mouth) * w0 * w0 - mouthV * 2 * w0 * 0.9) * h;
        mouth = Math.max(0, Math.min(1.1, mouth + mouthV * h));
      }
      if (target < 0.01 && mouth < 0.01) { mouth = 0; mouthV = 0; } // silent: fully closed
      wideS += ((sh.wide || 0) - wideS) * ease(0.11);
      roundS += ((sh.round || 0) - roundS) * ease(0.11);
      teethS += ((sh.teeth || 0) - teethS) * ease(0.06);
      asymS += (asymT - asymS) * ease(0.5);
      // expression: the line's smile while speaking; while listening it drifts gently, as faces do
      if (now > nextMood) { idleSmile = Math.random() < 0.5 ? 0 : 0.05 + Math.random() * 0.15; nextMood = now + 4000 + Math.random() * 6000; }
      const speakingNow = (sh.open || 0) > 0.02 || s - talkT < 0.8;
      smileS += ((sh.smile != null && (sh.smile > 0 || speakingNow) ? sh.smile : idleSmile) - smileS) * ease(0.4);
      // thinking (the AI is writing a reply): the eyes drift up and aside, the brows lift slightly
      thinkS += ((sh.think ? 1 : 0) - thinkS) * ease(0.25);
      if (thinkS > 0.3 && now > nextSacc) { gazeT = [-0.06, -0.035]; nextSacc = now + 600; }
      // listening while someone else talks: small, slow nods now and then, a slight tilt, a hint of a smile
      listenS += ((sh.listen ? 1 : 0) - listenS) * ease(0.6);
      if (listenS > 0.5 && !speakingNow && now > nextListen) {
        nodV += 0.003 + Math.random() * 0.004;
        if (Math.random() < 0.4) poseT[2] += (Math.random() - 0.5) * 0.03;
        if (Math.random() < 0.25) idleSmile = Math.min(0.3, idleSmile + 0.1);
        nextListen = now + 1600 + Math.random() * 2600;
      }
      const level = mouth;
      if (target > 0.3 && !inSyl) {
        inSyl = true; sylAmp = 0.8 + Math.random() * 0.3;
        if (Math.random() < 0.3) asymT = (Math.random() - 0.5) * 2;
        // stressed syllables: a small nod and sometimes a brow lift, like a speaker's beat gestures
        if (target > 0.5) {
          nodV += 0.005 + Math.random() * 0.006;
          if (Math.random() < 0.35) browT = 0.6 + Math.random() * 0.4;
          if (Math.random() < 0.25) { poseT[0] += (Math.random() - 0.5) * 0.05; poseT[2] += (Math.random() - 0.5) * 0.03; }
        }
      }
      else if (target < 0.12) inSyl = false;
      if (level > 0.25 && lastLevel <= 0.25) { wide = Math.random(); nodV -= 0.006 + Math.random() * 0.008; talkT = s; }
      lastLevel = level;
      // blinks, a little more often while talking
      let blink = 0;
      if (now > blinkAt) {
        const t = (now - blinkAt) / 150;
        blink = t < 1 ? Math.sin(t * Math.PI) : 0;
        if (t >= 1) blinkAt = now + (s - talkT < 3 ? 1800 : 2600) + Math.random() * 3200;
      }
      // small saccades with a quick move and a hold
      if (now > nextSacc) {
        gazeT = Math.random() < 0.6 ? [0, 0] : [(Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.04];
        nextSacc = now + 700 + Math.random() * 2600;
      }
      gaze[0] += (gazeT[0] - gaze[0]) * 0.35; gaze[1] += (gazeT[1] - gaze[1]) * 0.35;
      // emphasis nods: a damped spring kicked at the start of phrases
      nodV += -nod * 0.02 - nodV * 0.12; nod += nodV;

      // posture: people hold a pose for a few seconds, then shift and settle (a damped spring),
      // with more and bigger shifts while talking; tiny tremor keeps it from looking frozen
      const talking = s - talkT < 1.2;
      if (now > nextPose) {
        const k = talking ? 1 : 0.75;
        poseT = [(Math.random() - 0.5) * 0.15 * k, (Math.random() - 0.5) * 0.08 * k, (Math.random() - 0.5) * 0.07 * k];
        nextPose = now + (talking ? 700 + Math.random() * 1400 : 1500 + Math.random() * 3500);
        // the eyes lead a head turn, then come back to the camera
        if (Math.random() < 0.5) { gazeT = [poseT[0] * 0.9, -poseT[1] * 0.5]; nextSacc = now + 350 + Math.random() * 400; }
      }
      for (let k = 0; k < 3; k++) {
        poseV[k] += ((poseT[k] - poseC[k]) * 22 - poseV[k] * 8.5) * dt;
        poseC[k] += poseV[k] * dt;
      }
      // eyebrows lift on stressed syllables and settle
      browS += ((talking ? browT : thinkS * 0.35) - browS) * (1 - Math.exp(-dt / 0.12));
      browT *= Math.exp(-dt / 0.35);
      M.browLift = browS;
      deform(mouth, blink);
      const tremor = (f, ph) => Math.sin(s * f + ph) * 0.0025;
      const sway = (f, a) => Math.sin(s * f + swayPh) * a + Math.sin(s * f * 2.3 + swayPh * 1.7) * a * 0.35;
      const yaw = poseC[0] + sway(0.21, 0.018) + tremor(1.7, 0.3) + tremor(2.9, 1.1);
      const pitch = poseC[1] + nod - mouth * 0.018 + sway(0.17, 0.01) + tremor(2.3, 2.0);
      const roll = poseC[2] + sway(0.13, 0.012) + tremor(1.3, 0.7);
      const breath = Math.sin(s * Math.PI * 2 / 4.6);
      const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);

      for (let i = 0; i < M.N; i++) {
        const w = M.headW[i];
        let x = cur[i * 2], y = cur[i * 2 + 1], zz = M.z[i];
        if (w > 0.001) {
          // rotate about the pivot (y down, z toward the back), blended by the head weight
          let dx = x - px, dy = y - py, dz = zz - pz;
          let rx = dx * cyw + dz * syw, rz = -dx * syw + dz * cyw;                 // yaw
          let ry = dy * cp - rz * sp; rz = dy * sp + rz * cp;                       // pitch
          const qx = rx * cr - ry * sr, qy = rx * sr + ry * cr;                     // roll
          x += (qx + px - x) * w; y += (qy + py - y) * w; zz += (rz + pz - zz) * w;
        }
        y -= breath * 1.7 * (M.bodyW[i] + w * 0.6);
        pos[i * 3] = x; pos[i * 3 + 1] = -y; pos[i * 3 + 2] = -zz;
      }
      geo.attributes.position.needsUpdate = true;
      geo.computeBoundingSphere();

      // mouth interior where the lips have parted
      const gapNow = cur[14 * 2 + 1] - cur[13 * 2 + 1];
      const restGap = M.pts[14][1] - M.pts[13][1];
      if (mouth > 0.03 && gapNow > restGap + 0.6) {
        drawMouth(mctx, mc, M, cur, restGap);
        mtex.needsUpdate = true;
        // the quad sits where the canvas covers, moved like the head (weight 1 at the lips)
        const b = mc._box, cxm = b.x + b.w / 2, cym = b.y + b.h / 2, zm = M.z[13];
        let dx = cxm - px, dy = cym - py, dz = zm - pz;
        let rx = dx * cyw + dz * syw, rz = -dx * syw + dz * cyw;
        let ry = dy * cp - rz * sp; rz = dy * sp + rz * cp;
        const qx = rx * cr - ry * sr, qy = rx * sr + ry * cr;
        mquad.position.set(qx + px, -(qy + py - breath * 0.66), 10);
        mquad.rotation.set(0, 0, -roll);
        mquad.scale.set(b.w * Math.cos(yaw), b.h * Math.cos(pitch), 1);
        mquad.visible = true;
      } else mquad.visible = false;

      mat.uniforms.time.value = s;
      mmat.uniforms.time.value = s;
      const expo = 1 + 0.012 * Math.sin(s * 0.37) + 0.007 * Math.sin(s * 1.13 + 1.7);
      mat.uniforms.expo.value = expo; mmat.uniforms.expo.value = expo;
      renderer.render(scene, camera);
      schedule(frame);
    };
    schedule(frame);
    if (opts.onReady) opts.onReady({ kind: 'portrait', vertices: M.N, triangles: M.tris.length, width: M.W, height: M.H, canvas: gl });
  }).catch((err) => { if (opts.onError) opts.onError(err); stop(); });

  return stop;
}

/* Draws the parted mouth (from the photo when it was open, else a dark cavity with teeth). */
function drawMouth(ctx, c, M, cur, restGap) {
  const loop = INNER_LIP_LOOP;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  loop.forEach((i) => { x0 = Math.min(x0, cur[i * 2]); x1 = Math.max(x1, cur[i * 2]); y0 = Math.min(y0, cur[i * 2 + 1]); y1 = Math.max(y1, cur[i * 2 + 1]); });
  x0 = Math.floor(x0 - 2); y0 = Math.floor(y0 - 2); x1 = Math.ceil(x1 + 2); y1 = Math.ceil(y1 + 2);
  const scale = 3, w = (x1 - x0), h = (y1 - y0);
  if (c.width !== w * scale || c.height !== h * scale) { c.width = w * scale; c.height = h * scale; }
  c._box = { x: x0, y: y0, w, h };
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.setTransform(scale, 0, 0, scale, -x0 * scale, -y0 * scale);
  const path = (pts) => {
    ctx.beginPath();
    loop.forEach((i, j) => { const x = pts(i, 0), y = pts(i, 1); if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.closePath();
  };
  const C = (i, k) => cur[i * 2 + k];
  ctx.save();
  path(C);
  ctx.clip();
  // depth of the cavity: dark, warmer near the lips
  const midX = (C(78, 0) + C(308, 0)) / 2, midY = (C(13, 1) + C(14, 1)) / 2;
  const g = ctx.createRadialGradient(midX, midY, 0, midX, midY, (C(308, 0) - C(78, 0)) * 0.55);
  g.addColorStop(0, '#1a0708'); g.addColorStop(0.7, '#2c0d0f'); g.addColorStop(1, '#4a1a1c');
  ctx.fillStyle = g;
  ctx.fillRect(x0, y0, w, h);
  const gap = C(14, 1) - C(13, 1), mw = C(308, 0) - C(78, 0);
  if (M.mouthImg) {
    // your own open mouth (from the scan): the upper teeth stay with the upper lip, the lower teeth and
    // tongue drop with the jaw, scaled to the mouth's width now; the gap between them is the dark cavity
    const S = M.mouthPts, k = mw / Math.max(1, S.r[0] - S.l[0]), sx = (S.l[0] + S.r[0]) / 2;
    const mid = (C(13, 1) + C(14, 1)) / 2, iw = M.mouthImg.width * k, ih = M.mouthImg.height * k;
    ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, w, mid - y0); ctx.clip();
    ctx.drawImage(M.mouthImg, midX - sx * k, C(13, 1) - S.t[1] * k, iw, ih);
    ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(x0, mid, w, y0 + h - mid); ctx.clip();
    ctx.drawImage(M.mouthImg, midX - sx * k, C(14, 1) - S.b[1] * k, iw, ih);
    ctx.restore();
    // a little shadow deep inside, so the halves meet softly
    const dg = ctx.createLinearGradient(0, mid - gap * 0.3, 0, mid + gap * 0.3);
    dg.addColorStop(0, 'rgba(26,7,8,0)'); dg.addColorStop(0.5, 'rgba(26,7,8,.35)'); dg.addColorStop(1, 'rgba(26,7,8,0)');
    ctx.fillStyle = dg; ctx.fillRect(x0, mid - gap * 0.3, w, gap * 0.6);
  } else if (restGap > M.faceH * 0.02) {
    // the photo had an open mouth: its upper half stays with the upper teeth, the lower half drops with the jaw
    const R = (i, k) => M.pts[i][k];
    const rmid = (R(13, 1) + R(14, 1)) / 2;
    ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, w, rmid - y0); ctx.clip();
    ctx.drawImage(M.img, 0, 0); ctx.restore();
    ctx.save(); ctx.translate(0, C(14, 1) - R(14, 1)); ctx.beginPath(); ctx.rect(x0, rmid, w, h); ctx.clip();
    ctx.drawImage(M.img, 0, 0); ctx.restore();
  } else {
    // upper teeth just under the lip: ivory, darker toward the corners, with faint gaps between the front teeth
    const ty = Math.min(C(13, 1), C(82, 1), C(312, 1));
    const th = Math.min(gap * 0.45, M.faceH * 0.032);
    const tg = ctx.createLinearGradient(C(78, 0), 0, C(308, 0), 0);
    tg.addColorStop(0, 'rgba(95,80,72,0)'); tg.addColorStop(0.18, 'rgba(196,186,172,.9)'); tg.addColorStop(0.5, 'rgba(238,232,220,.97)');
    tg.addColorStop(0.82, 'rgba(196,186,172,.9)'); tg.addColorStop(1, 'rgba(95,80,72,0)');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.ellipse(midX, ty, mw * 0.46, th, 0, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = 'rgba(110,90,80,.22)'; ctx.lineWidth = 0.35;
    [-0.24, -0.12, 0, 0.12, 0.24].forEach((k) => { ctx.beginPath(); ctx.moveTo(midX + mw * k, ty); ctx.lineTo(midX + mw * k * 0.96, ty + th * (1 - Math.abs(k) * 1.6)); ctx.stroke(); });
    // lower teeth: only the tips, behind the lower lip, when the mouth is open wider
    if (gap > M.faceH * 0.03) {
      const by = C(14, 1), bh = Math.min(gap * 0.16, M.faceH * 0.012);
      ctx.fillStyle = 'rgba(205,196,182,.55)';
      ctx.beginPath(); ctx.ellipse(midX, by, mw * 0.3, bh, 0, Math.PI, 0); ctx.fill();
    }
    // the tongue, low in the mouth, lit from the front
    if (gap > M.faceH * 0.02) {
      const tgy = C(14, 1) - gap * 0.06;
      const tng = ctx.createRadialGradient(midX, tgy - gap * 0.2, 0, midX, tgy, mw * 0.32);
      tng.addColorStop(0, 'rgba(176,84,88,.75)'); tng.addColorStop(1, 'rgba(110,40,46,.55)');
      ctx.fillStyle = tng;
      ctx.beginPath(); ctx.ellipse(midX, tgy, mw * 0.3, gap * 0.34, 0, Math.PI, 0); ctx.fill();
    }
    // a soft shadow under the upper lip
    const sh = ctx.createLinearGradient(0, ty - 1, 0, ty + th * 0.7);
    sh.addColorStop(0, 'rgba(40,12,14,.6)'); sh.addColorStop(1, 'rgba(40,12,14,0)');
    ctx.fillStyle = sh; ctx.fillRect(x0, ty - 1, w, th * 0.7);
  }
  // the moist, darker inner edge of the lips, all round the opening
  ctx.save();
  path(C);
  ctx.strokeStyle = 'rgba(92,28,32,.38)';
  ctx.lineWidth = Math.max(0.8, gap * 0.12);
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  // soften the edge where the cavity meets the lips
  ctx.save();
  path(C);
  ctx.strokeStyle = 'rgba(60,20,22,.22)';
  ctx.lineWidth = 0.6;
  ctx.stroke();
  ctx.restore();
}
