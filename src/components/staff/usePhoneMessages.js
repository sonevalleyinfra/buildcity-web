import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { takeAskedTab } from "../../utils/messageTap";
import { initVendorPushNotifications, PARTNER_CHANNEL } from "../../utils/pushNotifications";

// Android can keep back all messages of the app, or only the order alerts
async function areMessagesOn() {
  try {
    if (!(await LocalNotifications.areEnabled()).value) return false;
    const { channels } = await LocalNotifications.listChannels();
    return channels.find((c) => c.id === PARTNER_CHANNEL.id)?.importance !== 0;
  } catch {
    return true; // an old Android that can't tell
  }
}

/**
 * In the partner app: this phone rings for the person who is signed in (id: the shop's, or the rep's or admin's own), and
 * a tap on a message opens the screen it is about with open(tab). In a browser nothing happens.
 * Returns what MessagesOff.jsx shows: { state: "on", "off", or "settings" once Android no longer asks; turnOn }.
 */
export default function usePhoneMessages(id, phone, open) {
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  });
  useEffect(() => {
    const goThere = () => {
      const tab = takeAskedTab();
      if (tab) openRef.current(tab);
    };
    goThere();
    window.addEventListener("buildcity_message_tapped", goThere);
    return () => window.removeEventListener("buildcity_message_tapped", goThere);
  }, []);

  const [state, setState] = useState("on");
  const setUp = () => initVendorPushNotifications(id, { phone }).catch(() => {});
  useEffect(() => {
    if (!id || !Capacitor.isNativePlatform()) return undefined;
    const look = async () => {
      if (document.visibilityState !== "visible") return;
      if (!(await areMessagesOn())) return setState((now) => (now === "on" ? "off" : now));
      await setUp(); // they were off when this phone was set up
      setState("on");
    };
    setUp().then(look);
    document.addEventListener("visibilitychange", look); // back from the phone's settings
    return () => document.removeEventListener("visibilitychange", look);
  }, [id, phone]);
  const turnOn = async () => {
    await setUp(); // Android asks, if it still does
    setState((await areMessagesOn()) ? "on" : "settings");
  };
  return { state, turnOn };
}
