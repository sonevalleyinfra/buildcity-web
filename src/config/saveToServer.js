import { authFetch } from "./authFetch";
import { createSave } from "../utils/serverSave";

/** await saveToServer("PATCH", "/api/v1/…", body): the saved record, or an Error to show (utils/serverSave.js) */
export const saveToServer = createSave(authFetch);
