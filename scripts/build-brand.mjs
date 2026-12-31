/**
 * YOU LIAN. Original outlines in a 100-unit square, drawn here to keep the
 * bar, weights, counters and spacing the same in the app and the artwork.
 * Run with node scripts/build-brand.mjs. No installed fonts are needed.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const base = fileURLToPath(new URL("../public/", import.meta.url));
await mkdir(base + "brand/", { recursive: true });
const ink = "#171b21";
const paper = "#ffffff";
const path = d => `<path d="${d}"/>`;
const group = (t, children) => `<g transform="${t}">${children}</g>`;
const symbol = (w, h, shapes, color = ink) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="${color}" role="img" aria-label="有練 YOU LIAN">${shapes}</svg>`;

// 有. The first stroke is the shaft. Its plates are cut separately so their
// narrow gaps stay transparent when the lettering is reversed on a dark field.
const weights = path("M0 17H6V10H12V34H6V27H0Z M15 5H24V39H15Z");
const bar = weights + path("M23 16H89V28H23Z") + group("translate(112 0) scale(-1 1)", weights);
const slash = path("M53 0H70C62 30 41 56 10 72L2 60Q40 38 53 0Z");
const moon = path("M31 37H93V88Q93 99 82 99H64L61 89H79V48H41V99H27V42Z M40 55H80V64H40Z M40 71H80V80H40Z");
const you = bar + slash + moon;

// 練. Keep the open space at the bottom of 糸 and both inward strokes of 柬.
const silk = path("M17 0L28 4L14 24L19 28L30 12L39 18L15 50L27 49L24 42L33 39L40 60L31 63L29 59L25 60V100H14V61L1 62L0 51L12 37L0 26Z M3 67L11 69L8 92L0 89Z M36 65L41 81L32 85L28 68Z");
const box = path("M43 9H108V20H43Z M69 0H81V100H69Z M43 26H106V65H43Z M54 36V55H95V36Z");
const grain = path("M55 40L62 37L68 51L61 54Z M83 51L89 37L95 40L90 54Z");
const roots = path("M62 63H76Q66 86 43 98L36 87Q55 77 62 63Z M87 62Q96 79 111 85L104 98Q82 85 76 63Z");
const lian = silk + box + grain + roots;

// Cut lettering for the English signature. The common baseline is 20.
const letter = {
  Y: "M0 0H6L10 8L14 0H20L12.8 13V20H7.2V13Z",
  O: "M7 0H13Q20 0 20 7V13Q20 20 13 20H7Q0 20 0 13V7Q0 0 7 0Z M8 4.6Q5.6 4.6 5.6 7V13Q5.6 15.4 8 15.4H12Q14.4 15.4 14.4 13V7Q14.4 4.6 12 4.6Z",
  U: "M0 0H5.6V12.5Q5.6 15.3 8 15.3H12Q14.4 15.3 14.4 12.5V0H20V13Q20 20 13 20H7Q0 20 0 13Z",
  L: "M0 0H5.5V15.2H16V20H0Z",
  I: "M0 0H5.5V20H0Z",
  A: "M0 20L7.5 0H14.7L22.2 20H16.4L15.1 16H7L5.6 20Z M8.5 11.8H13.6L11 4.7Z",
  N: "M0 0H5.6L14.5 11.8V0H20V20H14.6L5.5 8.2V20H0Z",
};
const type = positions => positions.map(([c, x]) => group(`translate(${x} 0)`, path(letter[c]))).join("");
const upper = type([["Y", 0], ["O", 23], ["U", 47]]);
const lower = type([["L", 0], ["I", 19], ["A", 27], ["N", 52]]);
const han = group("translate(11 0) skewX(-6)", you + group("translate(119 0)", lian));
const signature = group("translate(250 5) skewX(-6) scale(2)",
  group("scale(1.075 1)", upper) + group("translate(0 25)", lower),
);
const inline = han + signature;
const wideEnglish = type([["Y", 0], ["O", 32], ["U", 64], ["L", 112], ["I", 140], ["A", 158], ["N", 191]]);
const stacked = han + group("translate(10 116) scale(1.025)", wideEnglish);
const mark = group("translate(11 0) skewX(-6)", you);

const variants = [
  ["wordmark", 395, 100, inline],
  ["cover", 240, 139, stacked],
  ["han", 240, 100, han],
  ["mark", 124, 100, mark],
];
for (const [name, w, h, art] of variants) {
  const file = base + "brand/" + name;
  await writeFile(file + ".svg", symbol(w, h, art) + "\n");
  if (name === "wordmark" || name === "mark") {
    await writeFile(file + "-white.svg", symbol(w, h, art, paper) + "\n");
  }
}

// Maskable PWA artwork. Keep the white mark inside the central 80% diameter.
const tile = `<path fill="${ink}" d="M0 0H512V512H0Z"/>`;
const icon = symbol(512, 512, tile + group("translate(73 109) scale(2.95)", mark), paper);
await writeFile(base + "app-icon.svg", icon + "\n");
for (const size of [192, 512]) {
  await sharp(Buffer.from(icon)).resize(size, size).png().toFile(base + "app-icon-" + size + ".png");
}
