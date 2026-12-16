/**
 * The catalogue: every template this build ships, in gallery order.
 *
 * The order is the brief's — five groups of four — and is the order the
 * gallery shows when no filter is applied. Ids are permanent: a stored
 * selection names one, so a template is never renamed, only versioned.
 */
import type { CategoryId, DesignTemplate } from '../schema';
import { NATURAL_TEMPLATES } from './natural';
import { PREMIUM_TEMPLATES } from './premium';
import { CONTEMPORARY_TEMPLATES } from './contemporary';
import { DIGITAL_TEMPLATES } from './digital';
import { LEARNING_TEMPLATES } from './learning';
export declare const TEMPLATES: readonly DesignTemplate[];
export declare function templateById(id: string | null | undefined): DesignTemplate | null;
export declare function templatesIn(category: CategoryId | 'all'): DesignTemplate[];
/**
 * Search by name, description, keywords and category label. Every word in the
 * query must match somewhere, so "dark navy" narrows rather than widens.
 */
export declare function searchTemplates(query: string, pool?: readonly DesignTemplate[], categoryLabel?: (id: CategoryId) => string): DesignTemplate[];
export { NATURAL_TEMPLATES, PREMIUM_TEMPLATES, CONTEMPORARY_TEMPLATES, DIGITAL_TEMPLATES, LEARNING_TEMPLATES };
//# sourceMappingURL=index.d.ts.map