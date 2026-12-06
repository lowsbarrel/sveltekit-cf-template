export function authMethods(env: Env) {
	return {
		google: Boolean(env.GOOGLE_CLIENT_ID) && Boolean(env.GOOGLE_CLIENT_SECRET),
		email: Boolean(env.EMAIL) || Boolean(env.EMAIL_DEBUG)
	};
}
