import { createChunkAPI } from "../../media-upload-chunks.mjs";
const processPhoto = createChunkAPI();
export default (request, context) =>
  processPhoto(request, context, { process: true });
export const config = { path: "/api/media-upload/process" };
