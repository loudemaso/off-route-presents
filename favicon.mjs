import sharp from "sharp";

// Exclude the small PRESENTS caption below the stacked Off Route lettering.
export async function favicon(size) {
  const source = sharp("Resources/Brand/off-route-white-wordmark.png");
  const { width, height } = await source.metadata();
  const mark = await source.extract({ left: 0, top: 0, width, height: Math.round(height * 0.88) })
    .resize(484).png().toBuffer();
  const square = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" rx="108" fill="black"/></svg>');
  const icon = await sharp(square).composite([{input:mark,gravity:"centre"}]).png().toBuffer();
  return sharp(icon).resize(size).png().toBuffer();
}
