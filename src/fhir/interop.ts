const containsProperty =
  'http://hl7.org/fhir/5.0/StructureDefinition/extension-ValueSet.expansion.contains.property';

function isObject(item: unknown): item is Record<string, unknown> {
  return typeof item === 'object' && item !== null && !Array.isArray(item);
}

function objects(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isObject) : [];
}

/** Read one ValueSet.expansion.contains entry as native R5 properties, including R4 extensions. */
export function fhirExpansionProperties(entry: unknown): Record<string, unknown>[] {
  if (!isObject(entry)) return [];
  const native = objects(entry.property);
  if (native.length) return native;
  const properties: Record<string, unknown>[] = [];
  for (const ext of objects(entry.extension)) {
    if (ext.url !== containsProperty) continue;
    const parts = objects(ext.extension);
    const code = parts.find((p) => p.url === 'code')?.valueCode;
    const value = parts.find((p) => p.url === 'value' || p.url === 'value[x]');
    const key = value && Object.keys(value).find((k) => /^value[A-Z]/.test(k));
    if (typeof code === 'string' && code && value && key && value[key] != null) {
      properties.push({ code, [key]: value[key] });
    }
  }
  return properties;
}

/** Read the map reference on a $translate match, independently of the target Coding.version. */
export function fhirConceptMapReference(
  match: unknown,
): { url: string; version?: string } | undefined {
  if (!isObject(match)) return undefined;
  const refs = objects(match.part).filter((p) => p.name === 'source' || p.name === 'originMap');
  if (refs.length !== 1) return undefined;
  const ref = refs[0]?.valueUri ?? refs[0]?.valueCanonical;
  if (typeof ref !== 'string') return undefined;
  if (/^#[^|#\s]+$/.test(ref)) return { url: ref };
  const parsed = /^([^|#\s]+)(?:\|([^|#\s]+))?(#[^|#\s]+)?$/.exec(ref);
  if (!parsed) return undefined;
  const [, base, version, fragment = ''] = parsed;
  const url = base + fragment;
  return version ? { url, version } : { url };
}
