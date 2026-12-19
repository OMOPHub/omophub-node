import type { ResolveCommonOptions } from './resolve-common-options.js';

export interface ResolveCodeableConceptOptions extends ResolveCommonOptions {
  selectionPolicy?: 'legacy' | 'contextual';
  /** Optional human-readable description of the CodeableConcept. */
  text?: string;
}
