// The screen a tapped message is about (its data.tab, server/src/staffNotices.js). The open dashboard goes there, or else
// the next one that opens: a tap can start the app, and then it is here first.
let asked = null;

export function openMessage(data) {
  if (!data?.tab) return;
  asked = data.tab;
  window.dispatchEvent(new CustomEvent("buildcity_message_tapped"));
}

export function takeAskedTab() {
  const tab = asked;
  asked = null;
  return tab;
}
