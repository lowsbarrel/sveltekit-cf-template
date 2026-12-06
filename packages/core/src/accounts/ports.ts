import type { FileStore } from '../storage/ports';
import type { OwnedSubscription, UserPasskey, UserSession } from './domain';

export interface AccountRepository {
	emailFor(userId: string): Promise<string | null>;
	setImage(userId: string, image: string): Promise<boolean>;
	completeOnboarding(userId: string, at: Date): Promise<boolean>;
	hasPassword(userId: string): Promise<boolean>;
	listSessions(userId: string, now: Date): Promise<UserSession[]>;
	revokeSession(userId: string, sessionId: string): Promise<boolean>;
	revokeOtherSessions(userId: string, keepSessionId: string): Promise<void>;
	listPasskeys(userId: string): Promise<UserPasskey[]>;
	deletePasskey(userId: string, id: string): Promise<boolean>;
	ownedSubscriptions(userId: string): Promise<OwnedSubscription[]>;
	deleteUser(userId: string): Promise<boolean>;
}

export interface AccountPorts {
	accounts: AccountRepository;
	files: FileStore | null;
}
