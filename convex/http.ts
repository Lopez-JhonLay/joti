import { httpRouter } from 'convex/server';
import { httpAction } from './_generated/server';
import { mobileAuthResponse } from './lib/mobile_auth';
import { upload, image } from './attachments';

const http = httpRouter();
http.route({ path: '/evidence/upload', method: 'POST', handler: upload });
http.route({ path: '/evidence/image', method: 'GET', handler: image });
http.route({
  path: '/mobile-auth/complete',
  method: 'GET',
  handler: httpAction(async (_ctx, request) => mobileAuthResponse(request)),
});
export default http;
