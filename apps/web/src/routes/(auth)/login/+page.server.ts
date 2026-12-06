import { redirectSignedIn } from '../guest.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = redirectSignedIn;
