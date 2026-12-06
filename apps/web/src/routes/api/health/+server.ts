import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ request }) => {
	return Response.json({
		status: 'ok',
		runtime: request.cf ? 'cloudflare' : 'local'
	});
};
