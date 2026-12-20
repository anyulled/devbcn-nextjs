import { readFile } from "node:fs/promises";
import sharp from "sharp";

export async function renderWtcMilestone(input: { headline: string; datesLabel: string; ctaText: string }): Promise<Buffer> {
  const escape = (value: string) =>
    value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
  const lines = (text: string, width: number) =>
    text
      .trim()
      .split(/\s+/)
      .reduce<string[]>((result, word) => {
        const last = result.at(-1);
        if (last && `${last} ${word}`.length <= width) result[result.length - 1] = `${last} ${word}`;
        else if (word) result.push(word);
        return result;
      }, []);
  const headline = lines(input.headline, 25);
  const dates = lines(input.datesLabel, 40);
  const cta = lines(input.ctaText, 40);
  if (headline.length > 4 || dates.length > 3 || cta.length > 3 || [...headline, ...dates, ...cta].some((line) => line.length > 40)) {
    throw new Error("Milestone text is too long for the WTC image");
  }
  const text = (items: string[], y: number, size: number, color: string) =>
    items
      .map(
        (line, index) =>
          `<text x="80" y="${y + index * (size + 12)}" fill="${color}" font-family="sans-serif" font-size="${size}" font-weight="700">${escape(line)}</text>`
      )
      .join("");
  const overlay = Buffer.from(
    `<svg width="1080" height="1350" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="shade" x2="0" y2="1"><stop offset="0" stop-color="#081b33" stop-opacity=".2"/><stop offset=".48" stop-color="#081b33" stop-opacity=".72"/><stop offset="1" stop-color="#081b33" stop-opacity=".98"/></linearGradient></defs><rect width="1080" height="1350" fill="url(#shade)"/>${text(headline, 700, 64, "#ffffff")}${text(dates, 1060, 35, "#ffffff")}${text(cta, 1230, 32, "#00d9eb")}</svg>`
  );
  const [background, logo] = await Promise.all([readFile("public/assets/img/all-images/venue/wtc.webp"), readFile("public/assets/img/logo/logo.png")]);
  const logoBuffer = await sharp(logo).resize({ width: 280 }).png().toBuffer();
  return sharp(background)
    .resize(1080, 1350, { fit: "cover" })
    .composite([{ input: overlay }, { input: logoBuffer, left: 80, top: 70 }])
    .jpeg({ quality: 85 })
    .toBuffer();
}
