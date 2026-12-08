import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { generateDepthMap } from "img-auto-parallax-build";
import sharp from "sharp";
import { PARALLAX_PHOTOS } from "../config/parallax-photos";

const PUBLIC_DIR = join(process.cwd(), "public");

async function modifiedAt(path: string): Promise<number | null> {
  try {
    return (await stat(path)).mtimeMs;
  } catch {
    return null;
  }
}

// The depth tool only decodes JPEG and PNG, so other formats (the venue photo is WebP) are converted first.
async function readDecodableImage(path: string): Promise<Uint8Array> {
  const bytes = await readFile(path);
  if (/\.(?:jpe?g|png)$/i.test(extname(path))) {
    return bytes;
  }
  return sharp(bytes).png().toBuffer();
}

async function main() {
  const force = process.argv.includes("--force");

  for (const { src, depthSrc } of Object.values(PARALLAX_PHOTOS)) {
    const input = join(PUBLIC_DIR, src);
    const output = join(PUBLIC_DIR, depthSrc);
    const [inputTime, outputTime] = await Promise.all([modifiedAt(input), modifiedAt(output)]);

    if (inputTime === null) {
      throw new Error(`Source photo not found: ${src}`);
    }
    if (!force && outputTime !== null && outputTime >= inputTime) {
      console.log(`cached    ${depthSrc}`);
      continue;
    }

    const map = await generateDepthMap(await readDecodableImage(input));
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, map.png);
    console.log(`generated ${depthSrc} (${map.width}x${map.height} from ${basename(src)})`);
  }
}

main().catch((error: unknown) => {
  console.error("Depth map generation failed:", error);
  process.exitCode = 1;
});
