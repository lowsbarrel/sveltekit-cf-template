// Worker Previews declare no rate limiter, so an absent binding lets every request through.
export function rateLimiter(binding: RateLimit | undefined): (key: string) => Promise<boolean> {
	return async (key) => (binding ? (await binding.limit({ key })).success : true);
}
