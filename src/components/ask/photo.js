// The photo of a list, made small enough to send. Drawing it again also drops what the camera wrote into the file, such
// as the place where it was taken.
const STEPS = [[1568, 0.75], [1280, 0.7], [1024, 0.6]]; // longest side in pixels and JPEG quality, until it is small enough
const MAX_LETTERS = 880000; // the server takes 900,000 letters of base64
const PREFIX = "data:image/jpeg;base64,";

const UNREADABLE = "This photo can't be opened. Please choose another one.";

async function open(file) {
  const url = URL.createObjectURL(file);
  try {
    const picture = new Image();
    picture.src = url;
    await picture.decode();
    return picture;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function draw(picture, longest, quality) {
  const scale = Math.min(1, longest / Math.max(picture.naturalWidth, picture.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(picture.naturalHeight * scale));
  const pen = canvas.getContext("2d");
  pen.fillStyle = "#fff"; // under a picture with a see-through background
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

/** The chosen file as a data URL that can be shown and sent, or an Error to show */
export async function preparePhoto(file) {
  let picture;
  try {
    picture = await open(file);
  } catch {
    throw new Error(UNREADABLE);
  }
  for (const [longest, quality] of STEPS) {
    const photo = draw(picture, longest, quality);
    if (photo.startsWith(PREFIX) && photo.length <= MAX_LETTERS) return photo;
  }
  throw new Error(UNREADABLE);
}

/** What goes to the server: the picture without the words in front */
export const photoToSend = (photo) => photo.slice(PREFIX.length);

// A photo chosen on the home page waits here until the page that sends it has opened
let waiting = null;
export const handOverPhoto = (photo) => { waiting = photo; };
export const waitingPhoto = () => waiting;
