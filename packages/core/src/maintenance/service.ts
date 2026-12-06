import { purgeCutoffs, type PurgeResult } from './domain';
import type { MaintenancePorts } from './ports';

export function purgeExpired(ports: MaintenancePorts, now = new Date()): Promise<PurgeResult> {
	return ports.maintenance.purgeExpired(purgeCutoffs(now));
}
