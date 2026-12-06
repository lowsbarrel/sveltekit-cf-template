import type { PurgeResult } from './domain';

export interface MaintenanceRepository {
	purgeExpired(now: Date): Promise<PurgeResult>;
}

export interface MaintenancePorts {
	maintenance: MaintenanceRepository;
}
