import { createChunkAPI } from "../../media-upload-chunks.mjs";
export default createChunkAPI();
export const config = { path: ["/api/media-upload/chunks/:action", "/api/media-upload/status"] };
