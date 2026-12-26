// Something that is still used is never deleted: the admin is told what uses it instead.
const plural = (n, word) => `${n} ${n === 1 ? word : /ss$/.test(word) ? `${word}es` : `${word}s`}`;

// uses: [[count, "vendor listing"], ...]. Null when nothing uses it, else the body of a 409 answer.
function inUse(name, uses, advice) {
  const used = uses.filter(([count]) => count > 0).map(([count, word]) => plural(count, word));
  if (used.length === 0) return null;
  const list = used.length > 1 ? `${used.slice(0, -1).join(", ")} and ${used[used.length - 1]}` : used[0];
  return { error: `"${name}" can't be deleted. It is used by ${list}. ${advice}`, code: "IN_USE" };
}

module.exports = { inUse, plural };
