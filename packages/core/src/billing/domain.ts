export interface PlanLimits {
	maxTodos: number | null;
	maxMembers: number | null;
}

export interface Plan {
	id: string;
	priceMonthly: number;
	priceOnce?: number;
	oneTime?: boolean;
	trialDays: number;
	highlighted: boolean;
	paid: boolean;
	limits: PlanLimits;
}

const PLANS: Record<'free' | 'pro' | 'team' | 'lifetime', Plan> = {
	free: {
		id: 'free',
		priceMonthly: 0,
		trialDays: 0,
		highlighted: false,
		paid: false,
		limits: { maxTodos: 10, maxMembers: 1 }
	},
	pro: {
		id: 'pro',
		priceMonthly: 20,
		trialDays: 14,
		highlighted: true,
		paid: true,
		limits: { maxTodos: 1000, maxMembers: 10 }
	},
	team: {
		id: 'team',
		priceMonthly: 50,
		trialDays: 0,
		highlighted: false,
		paid: true,
		limits: { maxTodos: null, maxMembers: null }
	},
	lifetime: {
		id: 'lifetime',
		priceMonthly: 0,
		priceOnce: 300,
		oneTime: true,
		trialDays: 0,
		highlighted: false,
		paid: true,
		limits: { maxTodos: null, maxMembers: null }
	}
};

export type PlanId = keyof typeof PLANS;

export const FREE_PLAN: Plan = PLANS.free;

export const PLAN_LIST: Plan[] = Object.values(PLANS);

const PLAN_RANK = new Map(PLAN_LIST.map((p, i) => [p.id, i]));

export function planById(id: string): Plan | undefined {
	return Object.hasOwn(PLANS, id) ? PLANS[id as PlanId] : undefined;
}

function planRank(plan: Plan): number {
	return PLAN_RANK.get(plan.id) ?? -1;
}

export function bestPlan(plans: Plan[]): Plan {
	return plans.reduce((best, p) => (planRank(p) > planRank(best) ? p : best), FREE_PLAN);
}

export type ProductCatalog = Partial<Record<PlanId, string | undefined>>;

export function availablePlans(products: ProductCatalog): Plan[] {
	return PLAN_LIST.filter((p) => p.paid && Boolean(products[p.id as PlanId]));
}

export function planForProductId(
	products: ProductCatalog,
	productId: string | null | undefined
): Plan {
	if (productId) {
		for (const plan of PLAN_LIST) {
			if (plan.paid && products[plan.id as PlanId] === productId) return plan;
		}
	}
	return FREE_PLAN;
}

export const ENTITLED_STATUSES: Record<string, true> = {
	active: true,
	trialing: true,
	scheduled_cancel: true,
	paused: true
};

const ENTITLEMENT_GRACE_MS = 24 * 60 * 60 * 1000;

interface EntitlementRow {
	status: string;
	currentPeriodEnd?: Date | null;
}

export function isEntitled(row: EntitlementRow | null | undefined): boolean {
	if (!row || !ENTITLED_STATUSES[row.status]) return false;
	if (row.currentPeriodEnd && row.currentPeriodEnd.getTime() + ENTITLEMENT_GRACE_MS < Date.now()) {
		return false;
	}
	return true;
}

export type BillingTransition = 'active' | 'renewed' | 'canceled' | 'payment_failed';

export function classifyBillingTransition(
	prev: EntitlementRow | null | undefined,
	next: EntitlementRow
): BillingTransition | null {
	if (next.status === 'past_due') {
		return prev?.status === 'past_due' ? null : 'payment_failed';
	}
	const was = isEntitled(prev);
	const now = isEntitled(next);
	if (!was && now) return 'active';
	if (was && !now) return 'canceled';
	if (was && now) {
		const prevEnd = prev?.currentPeriodEnd?.getTime() ?? 0;
		const nextEnd = next.currentPeriodEnd?.getTime() ?? 0;
		return nextEnd > prevEnd ? 'renewed' : null;
	}
	return null;
}

export function entitledPlans(
	products: ProductCatalog,
	subscription: Subscription | null,
	purchases: Pick<Purchase, 'creemProductId'>[]
): Plan[] {
	const plans: Plan[] = [];
	if (subscription && isEntitled(subscription)) {
		plans.push(planForProductId(products, subscription.creemProductId));
	}
	for (const p of purchases) {
		const plan = planForProductId(products, p.creemProductId);
		if (plan.paid) plans.push(plan);
	}
	return plans;
}

export interface ProviderSubscription {
	creemSubscriptionId: string;
	creemCustomerId: string;
	creemProductId: string;
	status: string;
	currentPeriodEnd: Date | null;
}

export interface Subscription extends ProviderSubscription {
	organizationId: string;
	lastEventAt: Date;
}

export interface Purchase {
	organizationId: string;
	creemOrderId: string;
	creemCustomerId: string;
	creemProductId: string;
	status: string;
	purchasedAt: Date;
}

export interface SubscriptionSnapshot extends ProviderSubscription {
	organizationId: string | null;
}

export interface PurchaseSnapshot extends Omit<Purchase, 'organizationId' | 'status'> {
	organizationId: string | null;
	status: 'paid' | 'refunded';
}

export interface BillingEvent {
	id: string;
	type: string;
	createdAt: number;
	subscription: SubscriptionSnapshot | null;
	purchase: PurchaseSnapshot | null;
}

export type WebhookStatus = 'applied' | 'duplicate' | 'ignored' | 'unmapped' | 'stale';

export type BillingNotice = BillingTransition | 'lifetime';
