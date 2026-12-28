// What the browser sends with a question: the last turns of the conversation and maybe a photo. Nothing is saved here, so the
// browser sends its own copy back; every turn is checked again, and a made-up answer only fools the person who made it up.
const { readAnswer } = require("./answer");

const MAX_TURNS = 12;
const MAX_TEXT = 1500;
const MAX_HISTORY = 12000; // characters, the oldest turns go first
const MAX_PHOTO = 900000; // base64 characters
const JPEG_START = "/9j/"; // FF D8 FF in base64

// The AI service gets no phone numbers and no OTPs
const PRIVATE = [
  [/(?<!\d)(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g, "(phone number)"],
  [/\botp\b(\D{0,12})\d{4,8}\b/gi, "OTP$1(hidden)"],
];
const withoutPrivate = (text) => PRIVATE.reduce((all, [pattern, instead]) => all.replace(pattern, instead), text);

function readPhoto(photo) {
  if (photo === undefined || photo === null) return { value: null };
  if (typeof photo !== "string" || !photo.startsWith(JPEG_START) || !/^[A-Za-z0-9+/]+={0,2}$/.test(photo)) return { error: "This photo can't be read. Please choose another one." };
  if (photo.length > MAX_PHOTO) return { error: "This photo is too large. Please take it again or choose a smaller one." };
  return { value: photo };
}

function readTurn(turn) {
  if (turn?.role === "assistant") {
    // Product ids are matched with the price list later
    const answer = readAnswer(turn.answer, (id) => (typeof id === "string" && id.length <= 64 ? id : null));
    return answer ? { role: "assistant", answer } : null;
  }
  if (turn?.role !== "user" || typeof turn.text !== "string") return null;
  return { role: "user", text: withoutPrivate(turn.text.trim()), hadPhoto: turn.photo === true };
}

/** { turns, photo, said } or { error } to show */
function readConversation(body) {
  const sent = Array.isArray(body?.turns) ? body.turns : [];
  const last = sent.at(-1);
  const photo = readPhoto(body?.photo);
  if (photo.error) return photo;
  if (last?.role !== "user" || typeof last.text !== "string" || (!last.text.trim() && !photo.value)) return { error: "Write your question first." };
  if (last.text.length > MAX_TEXT) return { error: `Please keep your question under ${MAX_TEXT.toLocaleString("en-IN")} letters.` };

  const turns = [];
  let size = 0;
  for (const turn of sent.slice(-MAX_TURNS).reverse()) {
    const read = readTurn(turn);
    if (!read) return { error: "Something went wrong with this conversation. Please start a new one." };
    size += JSON.stringify(read).length;
    if (turns.length > 0 && size > MAX_HISTORY) break;
    turns.unshift(read);
  }
  // The conversation starts with the customer
  while (turns[0].role === "assistant") turns.shift();
  return { turns, photo: photo.value, said: turns.filter((t) => t.role === "user").map((t) => t.text).join(" ") };
}

/** The conversation for the AI service. codeOf(id): the product's code in today's price list, or null. */
function toMessages({ turns, photo }, codeOf) {
  return turns.map((turn, i) => {
    if (turn.role === "assistant") {
      const { answer } = turn;
      const list = answer.list.map((line) => ({ ...line, product: codeOf(line.product) || "" }));
      return { role: "assistant", content: JSON.stringify({ ...answer, list, products: answer.products.map(codeOf).filter(Boolean) }) };
    }
    if (photo && i === turns.length - 1) {
      return {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: photo } },
          { type: "text", text: turn.text || "This is a photo of my list." },
        ],
      };
    }
    return { role: "user", content: [turn.hadPhoto && "(I sent a photo of my list.)", turn.text].filter(Boolean).join(" ") || "(no text)" };
  });
}

module.exports = { MAX_TEXT, readConversation, toMessages, withoutPrivate };
