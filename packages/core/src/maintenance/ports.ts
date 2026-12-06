import type { PurgeCutoffs, PurgeResult } from './domain';

export interface MaintenanceRepository {
	purgeExpired(cutoffs: PurgeCutoffs): Promise<PurgeResult>;
}

export interface MaintenancePorts {
	maintenance: MaintenanceRepository;
}
