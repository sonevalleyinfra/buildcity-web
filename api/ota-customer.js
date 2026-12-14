// Over-the-air update check for the BuildCity Customer Android app (@capgo/capacitor-updater, self-hosted).
import { createOtaHandler } from "./_ota-handler.js";

export default createOtaHandler("https://www.buildcity.in/ota/customer/latest.json");
