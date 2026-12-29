import { useEffect, useRef } from "react";
import { takeAskedTab } from "../../utils/messageTap";
import { initVendorPushNotifications } from "../../utils/pushNotifications";

/**
 * In the partner app: this phone rings for the person who is signed in (id: the shop's, or the rep's or admin's own), and
 * a tap on a message opens the screen it is about with open(tab). In a browser nothing happens.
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
  useEffect(() => {
    if (id) initVendorPushNotifications(id, { phone }).catch(() => {});
  }, [id, phone]);
}
