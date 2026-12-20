import { expect, test } from 'vitest';
import { fhirConceptMapReference, fhirExpansionProperties } from '../../src/index.js';

test('reads R4/R4B contains extensions and prefers native R5 properties without duplication', () => {
  const property = (value: object) => ({
    url: 'http://hl7.org/fhir/5.0/StructureDefinition/extension-ValueSet.expansion.contains.property',
    extension: [
      { url: 'value', ...value },
      { url: 'code', valueCode: 'example' },
    ],
  });
  const extension = [
    { url: 'other' },
    property({ valueBoolean: false }),
    property({ valueInteger: 0 }),
    property({ valueCoding: { code: '001' } }),
    property({}),
  ];
  const expected = [
    { code: 'example', valueBoolean: false },
    { code: 'example', valueInteger: 0 },
    { code: 'example', valueCoding: { code: '001' } },
  ];
  expect(fhirExpansionProperties({ extension })).toEqual(expected);
  expect(fhirExpansionProperties({ property: expected, extension })).toEqual(expected);
  expect(fhirExpansionProperties({})).toEqual([]);
  expect(fhirExpansionProperties(undefined)).toEqual([]);
});

test('reads legacy and versioned match parts without using Coding.version as the map version', () => {
  const url = 'http://hl7.org/fhir/uv/omop/ConceptMap/EncounterAdmitSource';
  const coding = { name: 'concept', valueCoding: { version: '20240830' } };
  for (const name of ['source', 'originMap']) {
    expect(fhirConceptMapReference({ part: [coding, { name, valueUri: `${url}|2.0.0` }] })).toEqual(
      { url, version: '2.0.0' },
    );
    expect(
      fhirConceptMapReference({ part: [{ name, valueCanonical: `${url}|2.0.0#group` }] }),
    ).toEqual({ url: `${url}#group`, version: '2.0.0' });
    expect(fhirConceptMapReference({ part: [{ name, valueUri: url }] })).toEqual({ url });
    expect(
      fhirConceptMapReference({ part: [{ name, valueCanonical: `${url}|20240830` }] }),
    ).toEqual({ url, version: '20240830' });
  }
  expect(fhirConceptMapReference({ part: [coding] })).toBeUndefined();
  expect(
    fhirConceptMapReference({ part: [{ name: 'originMap', valueCanonical: '#map' }] }),
  ).toEqual({ url: '#map' });
  expect(
    fhirConceptMapReference({ part: [{ name: 'originMap', valueCanonical: '#' }] }),
  ).toBeUndefined();
  expect(fhirConceptMapReference(undefined)).toBeUndefined();
  expect(
    fhirConceptMapReference({ part: [{ name: 'source', valueUri: `${url}|a|b` }] }),
  ).toBeUndefined();
  expect(
    fhirConceptMapReference({
      part: [
        { name: 'source', valueUri: url },
        { name: 'originMap', valueUri: `${url}|a` },
      ],
    }),
  ).toBeUndefined();
});
