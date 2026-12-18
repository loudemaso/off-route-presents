import { createHmac, timingSafeEqual } from 'node:crypto';
import { isProduction, writableStore } from '../../content-store.mjs';
import { privateHeaders } from '../../auth.mjs';
import { createPublisher } from './publish-content.mjs';
const TOKEN_KEY = 'webhook/verification';
const supported = new Set(['page.created','page.properties_updated','page.content_updated','page.deleted','page.undeleted']);
function equal(a, b) {
  return Boolean(a && b && Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b)));
}
export function createWebhook({openStore = writableStore, publish = createPublisher({authorize: () => true}), setupSecret = () => process.env.NOTION_WEBHOOK_SETUP_SECRET} = {}) {
  return async (request, context) => {
    // An unguessable setup URL protects the one-time Notion verification exchange.
    if (!equal(new URL(request.url).pathname.split('/').pop(), setupSecret())) return new Response('Not found', {status:404, headers:privateHeaders});
    const store = await openStore(context);
    const saved = await store.get(TOKEN_KEY, {type:'json'});
    if (request.method === 'GET') {
      if (!equal(request.headers.get('x-setup-secret'), setupSecret()) || saved?.verified) return new Response('Forbidden', {status:403, headers:privateHeaders});
      return Response.json({verification_token:saved?.token ?? null}, {headers:privateHeaders});
    }
    const raw = await request.text();
    let payload;
    try { payload = JSON.parse(raw); } catch { return new Response('Invalid JSON', {status:400}); }
    if (payload.verification_token && !saved) {
      if (typeof payload.verification_token !== 'string' || payload.verification_token.length > 512) return new Response('Invalid token',{status:400});
      await store.setJSON(TOKEN_KEY, {token:payload.verification_token,verified:false}, {onlyIfNew:true});
      return new Response('Verification received', {headers:privateHeaders});
    }
    const signature = saved && 'sha256=' + createHmac('sha256',saved.token).update(raw).digest('hex');
    if (!equal(request.headers.get('x-notion-signature'), signature)) return new Response('Unauthorized',{status:401,headers:privateHeaders});
    if (!saved.verified) await store.setJSON(TOKEN_KEY, {...saved,verified:true});
    if (!supported.has(payload.type)) return Response.json({ignored:true},{headers:privateHeaders});
    const changed = payload.type === "page.properties_updated" ? payload.data?.updated_properties : undefined;
    const response = await publish(new Request('https://internal/publish', {method:'POST',body:JSON.stringify({page_id:payload.entity?.id})}), context, changed);
    // Ignore other accessible tables without creating retry storms.
    if (response.status === 403) return Response.json({ignored:true},{headers:privateHeaders});
    return response;
  };
}
const webhook = createWebhook();
export default function notionEvents(request, context) {
  if (!isProduction(context))
    return new Response('Forbidden', {status:403, headers:privateHeaders});
  return webhook(request, context);
}
export const config = {path:'/notion-events/:key', method:['POST','GET']};
