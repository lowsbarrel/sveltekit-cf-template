import type { Analytics } from '../analytics/ports';
import type { Mailer } from '../mailers/ports';
import type { OrganizationPorts } from '../organizations/ports';
import type {
	BillingEvent,
	ProductCatalog,
	ProviderSubscription,
	Purchase,
	Subscription
} from './domain';

interface BillingContact {
	email: string;
	locale: string | null;
	role: string;
}

export interface BillingRepository {
	transaction<T>(run: (tx: BillingRepository) => Promise<T>): Promise<T>;
	findSubscription(organizationId: string): Promise<Subscription | null>;
	findSubscriptionOrg(creemSubscriptionId: string): Promise<string | null>;
	saveSubscription(subscription: Subscription, onlyIfNewer?: boolean): Promise<void>;
	listPaidPurchases(organizationId: string): Promise<Purchase[]>;
	addPurchase(purchase: Purchase): Promise<boolean>;
	refundPurchase(creemOrderId: string): Promise<Purchase | null>;
	claimWebhookEvent(id: string, type: string): Promise<boolean>;
	lastWebhookAt(): Promise<Date | null>;
	listContacts(organizationId: string): Promise<BillingContact[]>;
	findUserEmail(userId: string): Promise<string | null>;
}

interface CheckoutRequest {
	productId: string;
	successUrl: string;
	email: string;
	requestId: string;
	metadata: { organizationId: string; userId: string };
}

export interface BillingProvider {
	readonly configured: boolean;
	readonly webhookConfigured: boolean;
	createCheckout(request: CheckoutRequest): Promise<{ id: string; url: string }>;
	portalUrl(creemCustomerId: string): Promise<string>;
	cancelSubscription(creemSubscriptionId: string, mode: 'immediate' | 'scheduled'): Promise<void>;
	fetchSubscription(creemSubscriptionId: string): Promise<ProviderSubscription>;
	verifyWebhook(rawBody: string, headers: Headers): Promise<BillingEvent>;
}

export interface BillingPorts {
	billing: BillingRepository;
	products: ProductCatalog;
	provider: BillingProvider;
	organizations: OrganizationPorts;
	mailer: Mailer;
	analytics: Analytics;
	defer(promise: Promise<unknown>): void;
}
