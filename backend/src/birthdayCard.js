var sharp = require("sharp");

var CARD_WIDTH = 600;
var CARD_HEIGHT = 800;
var PHOTO_SIZE = 200;

var TOP_COLOR = { r: 42, g: 78, b: 98 };
var BOTTOM_COLOR = { r: 26, g: 55, b: 70 };

function escapeXml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function createTextSvg(width, height, nombre) {
  var safeName = escapeXml(nombre);
  return Buffer.from(
    '<svg width="' + width + '" height="' + height + '" xmlns="http://www.w3.org/2000/svg">' +
    "<style>" +
    ".title { font-family: Georgia, Times New Roman, serif; font-size: 44px; font-weight: bold; fill: #D4AF37; text-anchor: middle; }" +
    ".name { font-family: Georgia, Times New Roman, serif; font-size: 36px; font-weight: bold; fill: #FFFFFF; text-anchor: middle; }" +
    ".verse-ref { font-family: Georgia, Times New Roman, serif; font-size: 22px; font-weight: bold; fill: #D4AF37; text-anchor: middle; }" +
    ".verse-text { font-family: Georgia, Times New Roman, serif; font-size: 18px; fill: #E8E0D0; text-anchor: middle; font-style: italic; }" +
    "</style>" +
    '<text x="300" y="100" class="title">\u00a1Feliz Cumplea\u00f1os!</text>' +
    '<text x="300" y="620" class="name">' + safeName + "</text>" +
    '<text x="300" y="670" class="verse-ref">N\u00fameros 6:24</text>' +
    '<text x="300" y="700" class="verse-text">\u00abJehov\u00e1 te bendiga, y te guarde\u00bb</text>' +
    "</svg>"
  );
}

function buildGradientSvg() {
  return [
    '<svg width="' + CARD_WIDTH + '" height="' + CARD_HEIGHT + '" xmlns="http://www.w3.org/2000/svg">',
    "<defs>",
    '<linearGradient id="bg" x1="0%" y1="0%" x2="0%" y2="100%">',
    '<stop offset="0%" style="stop-color:rgb(' + TOP_COLOR.r + "," + TOP_COLOR.g + "," + TOP_COLOR.b + ')" />',
    '<stop offset="100%" style="stop-color:rgb(' + BOTTOM_COLOR.r + "," + BOTTOM_COLOR.g + "," + BOTTOM_COLOR.b + ')" />',
    "</linearGradient>",
    '<linearGradient id="accent" x1="0%" y1="0%" x2="100%" y2="0%">',
    '<stop offset="0%" style="stop-color:#D4AF37;stop-opacity:0" />',
    '<stop offset="50%" style="stop-color:#D4AF37;stop-opacity:0.3" />',
    '<stop offset="100%" style="stop-color:#D4AF37;stop-opacity:0" />',
    "</linearGradient>",
    "</defs>",
    '<rect width="' + CARD_WIDTH + '" height="' + CARD_HEIGHT + '" fill="url(#bg)" />',
    '<rect x="0" y="140" width="' + CARD_WIDTH + '" height="3" fill="url(#accent)" />',
    '<rect x="0" y="730" width="' + CARD_WIDTH + '" height="3" fill="url(#accent)" />',
    "</svg>"
  ].join("\n");
}

async function generateBirthdayCard(fotoBufferOrNull, nombre) {
  if (!fotoBufferOrNull) {
    return null;
  }

  var gradientSvg = buildGradientSvg();
  var layers = [await sharp(Buffer.from(gradientSvg)).png().toBuffer()];

  var circleMask = Buffer.from(
    '<svg width="' + PHOTO_SIZE + '" height="' + PHOTO_SIZE + '" xmlns="http://www.w3.org/2000/svg">' +
    '<circle cx="' + (PHOTO_SIZE / 2) + '" cy="' + (PHOTO_SIZE / 2) + '" r="' + (PHOTO_SIZE / 2) + '" fill="white" />' +
    "</svg>"
  );

  var photoResized = await sharp(fotoBufferOrNull)
    .resize(PHOTO_SIZE, PHOTO_SIZE, { fit: "cover", position: "center" })
    .png()
    .toBuffer();

  var photoCircular = await sharp(photoResized)
    .composite([{ input: circleMask, blend: "dest-in" }])
    .png()
    .toBuffer();

  var borderSize = 6;
  var borderCircle = Buffer.from(
    '<svg width="' + (PHOTO_SIZE + borderSize * 2) + '" height="' + (PHOTO_SIZE + borderSize * 2) + '" xmlns="http://www.w3.org/2000/svg">' +
    '<circle cx="' + (PHOTO_SIZE / 2 + borderSize) + '" cy="' + (PHOTO_SIZE / 2 + borderSize) + '" r="' + (PHOTO_SIZE / 2 + borderSize - 1) + '" fill="none" stroke="#D4AF37" stroke-width="' + borderSize + '" />' +
    "</svg>"
  );

  var photoWithBorder = await sharp({
    create: {
      width: PHOTO_SIZE + borderSize * 2,
      height: PHOTO_SIZE + borderSize * 2,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      { input: photoCircular, top: borderSize, left: borderSize },
      { input: borderCircle, top: 0, left: 0 },
    ])
    .png()
    .toBuffer();

  var photoX = Math.round((CARD_WIDTH - (PHOTO_SIZE + borderSize * 2)) / 2);
  var photoY = 180;

  layers.push(
    await sharp({
      create: {
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([{ input: photoWithBorder, top: photoY, left: photoX }])
      .png()
      .toBuffer()
  );

  var textSvg = createTextSvg(CARD_WIDTH, CARD_HEIGHT, nombre);
  layers.push(await sharp(textSvg).png().toBuffer());

  var result = await sharp({
    create: {
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(layers.map(function (buf) { return { input: buf, top: 0, left: 0 }; }))
    .jpeg({ quality: 90 })
    .toBuffer();

  return result;
}

module.exports = { generateBirthdayCard };
