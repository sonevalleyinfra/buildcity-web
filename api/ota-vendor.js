// Over-the-air update check for the BuildCity Partner/Vendor Android app (@capgo/capacitor-updater, self-hosted).
import { createOtaHandler } from "./_ota-handler.js";

export default createOtaHandler("https://www.buildcity.in/ota/vendor/latest.json");
