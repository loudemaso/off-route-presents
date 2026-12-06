import { createIntakeAPI } from "../../media-upload-service.mjs";
export default createIntakeAPI();
export const config = { path: "/api/media-upload/:action" };
